/// <reference path="../pb_data/types.d.ts" />

// Serving the built app.
//
// PocketBase's own --indexFallback answers *every* unmatched path with
// index.html and a 200, so a typo, a truncated shared link or a probe becomes
// another indexable copy of the landing page. This replaces it with a fallback
// that knows which paths are real.
//
// Registering '/{path...}' shadows PocketBase's static route entirely, so this
// has to serve the files itself: without the $apis.static call below, every
// asset 404s and the site comes up blank.

routerUse((e) => {
  const path = e.request.url.path;
  if (path === '/_' || path.startsWith('/_/') || path.startsWith('/api/')) {
    e.response.header().set('X-Robots-Tag', 'noindex, nofollow');
  }
  return e.next();
});

routerAdd('GET', '/{path...}', (e) => {
  const dir = `${__hooks}/../pb_public`;
  try {
    return $apis.static($os.dirFS(dir), false)(e);
  } catch {
    const path = e.request.pathValue('path');
    // An unknown endpoint is an API error, not a page.
    if (path.startsWith('api/')) throw new NotFoundError();

    // The client-side routes, which have no file of their own. Must match the
    // routes in frontend/src/routes/ — anything missing here becomes a 404 on
    // a page that exists.
    const known = path === '' || path === 'survey';
    return e.html(known ? 200 : 404, toString($os.readFile(`${dir}/index.html`)));
  }
});
