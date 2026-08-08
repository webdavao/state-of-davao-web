/// <reference path="../pb_data/types.d.ts" />

// The only public write path; the collections are superuser-only over REST.
//
// Each handler runs in its own isolated runtime and cannot see anything
// declared in this file's scope, hence the require() inside every handler.

routerAdd('GET', '/api/survey/editions', (e) => {
  const survey = require(`${__hooks}/lib/survey.js`);
  return e.json(200, { editions: survey.listEditions() });
});

routerAdd('GET', '/api/survey/schema/{edition}', (e) => {
  const survey = require(`${__hooks}/lib/survey.js`);
  const edition = survey.loadEdition(e.request.pathValue('edition'));
  if (!edition) throw new NotFoundError('Unknown edition.');
  return e.json(200, edition);
});

routerAdd('POST', '/api/survey/submit', (e) => {
  const survey = require(`${__hooks}/lib/survey.js`);

  const body = e.requestInfo().body || {};

  // Checked first, so a rejection says nothing about the edition.
  // See frontend/src/components/survey/honeypot.tsx.
  if (body.hp && String(body.hp).trim() !== '') {
    $app.logger().warn('rejected a submission that filled the honeypot');
    throw new BadRequestError('The submission could not be accepted.');
  }

  const edition = survey.loadEdition(body.edition);
  if (!edition) throw new NotFoundError('Unknown edition.');
  if (edition.status !== 'open') {
    throw new BadRequestError(`The ${edition.edition} survey is not accepting responses.`);
  }

  const answers = body.answers;
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    throw new BadRequestError('Expected an "answers" object.');
  }

  const built = survey.buildRows(edition, answers);
  const source = typeof body.source === 'string' ? body.source.substring(0, 32) : 'web';
  const id = survey.submitResponse(edition, built.rows, built.email, source);

  return e.json(200, { id: id, edition: edition.edition, answers: built.rows.length });
});
