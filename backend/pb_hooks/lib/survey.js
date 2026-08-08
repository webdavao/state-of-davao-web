/// <reference path="../../pb_data/types.d.ts" />

// A PocketBase route handler runs in its own isolated runtime and cannot close
// over the hook file's scope, so shared code lives here and is require()d
// *inside* each handler. See the project docs.
//
// loadEdition reads from disk on every call, so a schema edit goes live without
// a restart. Hence the revision snapshot is taken on submit rather than at boot.

const SCHEMA_DIR = `${__hooks}/../schema`;

function loadEdition(code) {
  if (!/^[A-Za-z0-9._-]+$/.test(code || '')) return null; // no path traversal
  try {
    return JSON.parse(toString($os.readFile(`${SCHEMA_DIR}/${code}.json`)));
  } catch (err) {
    return null;
  }
}

function listEditions() {
  const out = [];
  for (const entry of $os.readDir(SCHEMA_DIR)) {
    if (entry.isDir() || !entry.name().endsWith('.json')) continue;
    const edition = loadEdition(entry.name().replace(/\.json$/, ''));
    if (edition) {
      out.push({
        edition: edition.edition,
        version: edition.version,
        title: edition.title,
        status: edition.status,
      });
    }
  }
  return out.sort((a, b) => String(b.edition).localeCompare(String(a.edition)));
}

function allQuestions(edition) {
  const out = [];
  for (const section of edition.sections) {
    for (const question of section.questions || []) out.push(question);
  }
  return out;
}

// Object keys sorted, so reindenting or reordering is not a new revision.
function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
}

/**
 * Identifies the instrument a respondent actually saw, which `version` cannot:
 * it is hand-typed. Returns { hash, json }, json being exactly what was hashed.
 */
function revisionOf(edition) {
  const instrument = {};
  for (const key of Object.keys(edition)) {
    // Deployment state, not the instrument: draft -> open -> closed is not
    // three revisions.
    if (key !== 'status') instrument[key] = edition[key];
  }
  const json = canonicalJson(instrument);
  return { hash: $security.sha256(json), json: json };
}

function findSnapshot(code, hash) {
  try {
    return $app.findFirstRecordByFilter(
      'schema_snapshots',
      'edition = {:edition} && hash = {:hash}',
      { edition: code, hash: hash },
    );
  } catch (err) {
    return null; // not found
  }
}

// Written before the response rather than with it: a lost race here is
// recoverable, a lost response is not.
function ensureSnapshot(edition, revision) {
  if (findSnapshot(edition.edition, revision.hash)) return;

  const record = new Record($app.findCollectionByNameOrId('schema_snapshots'));
  record.set('edition', edition.edition);
  record.set('version', edition.version);
  record.set('hash', revision.hash);
  record.set('schema', revision.json);
  try {
    $app.save(record);
  } catch (err) {
    // Lost a race on the unique index; the row existing is all that matters.
    if (!findSnapshot(edition.edition, revision.hash)) throw err;
  }
}

function matchesGate(value, target) {
  const targets = Array.isArray(target) ? target : [target];
  return typeof value === 'string' && targets.indexOf(value) !== -1;
}

// Asymmetric on an unanswered gate: equals hides (nothing has matched),
// notEquals shows (nothing has ruled it out). Mirrors frontend/src/lib/answers.ts.
function isVisible(question, answers) {
  const when = question.showWhen;
  if (!when) return true;
  const value = answers[when.question];
  if (when.notEquals !== undefined) return !matchesGate(value, when.notEquals);
  if (when.equals !== undefined) return matchesGate(value, when.equals);
  return true;
}

const isBlank = (v) => v === undefined || v === null || v === '';

// Only turned into ValidationError instances at throw time: PocketBase rewrites
// anything else in an error's data payload into a generic "Invalid value.".
const problem = (code, message) => ({ code: code, message: message });

// Reserved: a schema must not define an option with this key.
const OTHER_KEY = 'other';
// "__" rather than ".", which react-hook-form reads as a nested path.
const OTHER_SUFFIX = '__other';
const OTHER_MAX = 200;

/** Returns { text } when acceptable, or { error }. */
function readOtherText(question, answers, selected) {
  const raw = answers[question.key + OTHER_SUFFIX];
  const text = typeof raw === 'string' ? raw.trim() : '';

  if (!selected) {
    if (text) {
      return {
        error: problem('validation_other_not_selected', 'text given without choosing "other"'),
      };
    }
    return { text: '' };
  }
  if (!question.allowOther) {
    return { error: problem('validation_unknown_option', `unknown option "${OTHER_KEY}"`) };
  }
  if (!text) {
    return { error: problem('validation_other_required', 'choosing "other" needs a value') };
  }
  if (text.length > OTHER_MAX) {
    return {
      error: problem('validation_too_long', `longer than ${OTHER_MAX} characters`),
    };
  }
  return { text: text };
}

// Pure: no database work happens here.
function buildRows(edition, answers) {
  const rows = [];
  const errors = {};
  let email = null;

  const questions = allQuestions(edition);
  // The write-in text is a sibling entry rather than part of the answer, so a
  // multi-select stays a plain array of option keys.
  const known = {};
  for (const q of questions) {
    known[q.key] = true;
    if (q.allowOther) known[q.key + OTHER_SUFFIX] = true;
  }
  for (const key of Object.keys(answers)) {
    if (!known[key]) errors[key] = problem('validation_unknown_question', 'unknown question');
  }

  for (const question of questions) {
    const value = answers[question.key];
    const key = question.key;

    if (!isVisible(question, answers)) {
      if (!isBlank(value)) {
        errors[key] = problem('validation_not_applicable', 'answered but not applicable');
      }
      continue;
    }

    if (isBlank(value) || (Array.isArray(value) && value.length === 0)) {
      // By role, not by the required flag: a stray edit to that flag must not
      // be able to let an unconsented response through.
      if (question.role === 'consent') {
        errors[key] = problem('validation_consent_required', 'consent is required');
      } else if (question.required) {
        errors[key] = problem('validation_required', 'required');
      }
      continue;
    }

    const add = (fields) => {
      const row = {
        question_key: key,
        row_key: '',
        value_key: '',
        value_text: '',
        value_number: null,
      };
      for (const k of Object.keys(fields)) row[k] = fields[k];
      rows.push(row);
    };

    const optionKeys = {};
    for (const o of question.options || []) optionKeys[o.key] = true;

    switch (question.type) {
      case 'boolean': {
        if (typeof value !== 'boolean') {
          errors[key] = problem('validation_invalid_type', 'expected a boolean');
          break;
        }
        if (question.role === 'consent' && value !== true) {
          errors[key] = problem('validation_consent_required', 'consent is required');
          break;
        }
        add({ value_key: value ? 'true' : 'false' });
        break;
      }

      case 'single_choice': {
        if (typeof value !== 'string') {
          errors[key] = problem('validation_invalid_type', 'expected a single option key');
          break;
        }
        const chose = value === OTHER_KEY;
        if (!chose && !optionKeys[value]) {
          errors[key] = problem('validation_unknown_option', `unknown option "${value}"`);
          break;
        }
        const other = readOtherText(question, answers, chose);
        if (other.error) {
          errors[key] = other.error;
          break;
        }
        add(chose ? { value_key: OTHER_KEY, value_text: other.text } : { value_key: value });
        break;
      }

      case 'multi_choice': {
        if (!Array.isArray(value)) {
          errors[key] = problem('validation_invalid_type', 'expected an array of option keys');
          break;
        }
        const choseOther = value.indexOf(OTHER_KEY) !== -1;
        const unknown = value.filter((v) => !optionKeys[v] && v !== OTHER_KEY);
        if (unknown.length) {
          errors[key] = problem('validation_unknown_option', `unknown option(s): ${unknown.join(', ')}`);
          break;
        }
        const seen = {};
        let dupe = false;
        for (const v of value) {
          if (seen[v]) dupe = true;
          seen[v] = true;
        }
        if (dupe) {
          errors[key] = problem('validation_duplicate_option', 'duplicate options');
          break;
        }
        if (question.maxSelect && value.length > question.maxSelect) {
          errors[key] = problem(
            'validation_too_many_options',
            `select at most ${question.maxSelect}`,
          );
          break;
        }
        // Only once answered: the question itself stays skippable.
        if (question.minSelect && value.length < question.minSelect) {
          errors[key] = problem(
            'validation_too_few_options',
            `select at least ${question.minSelect}`,
          );
          break;
        }
        const otherMulti = readOtherText(question, answers, choseOther);
        if (otherMulti.error) {
          errors[key] = otherMulti.error;
          break;
        }
        for (const v of value) {
          add(v === OTHER_KEY ? { value_key: OTHER_KEY, value_text: otherMulti.text } : { value_key: v });
        }
        break;
      }

      case 'scale': {
        const n = Number(value);
        const scale = question.scale || {};
        if (!Number.isInteger(n) || n < scale.min || n > scale.max) {
          errors[key] = problem(
            'validation_out_of_range',
            `expected a whole number between ${scale.min} and ${scale.max}`,
          );
          break;
        }
        add({ value_number: n });
        break;
      }

      case 'text':
      case 'long_text': {
        if (typeof value !== 'string') {
          errors[key] = problem('validation_invalid_type', 'expected text');
          break;
        }
        const text = value.trim();
        if (!text) {
          if (question.required) errors[key] = problem('validation_required', 'required');
          break;
        }
        if (text.length > 5000) {
          errors[key] = problem('validation_too_long', 'longer than 5000 characters');
          break;
        }
        add({ value_text: text });
        break;
      }

      case 'matrix': {
        if (typeof value !== 'object' || Array.isArray(value)) {
          errors[key] = problem('validation_invalid_type', 'expected an object of row key -> column key');
          break;
        }
        const rowKeys = {};
        for (const r of question.rows) rowKeys[r.key] = true;
        const colKeys = {};
        for (const c of question.columns) colKeys[c.key] = true;

        let bad = null;
        for (const rowKey of Object.keys(value)) {
          if (!rowKeys[rowKey]) {
            bad = problem('validation_unknown_row', `unknown row "${rowKey}"`);
            break;
          }
          const picked = value[rowKey];
          const picks = question.multiple ? picked : [picked];
          if (!Array.isArray(picks)) {
            bad = problem('validation_invalid_type', `row "${rowKey}" expects a single column key`);
            break;
          }
          for (const col of picks) {
            if (!colKeys[col]) {
              bad = problem('validation_unknown_option', `unknown column "${col}" for row "${rowKey}"`);
              break;
            }
            rows.push({
              question_key: key,
              row_key: rowKey,
              value_key: col,
              value_text: '',
              value_number: null,
            });
          }
          if (bad) break;
        }
        if (bad) {
          errors[key] = bad;
          break;
        }

        if (question.required) {
          const missing = question.rows.filter((r) => isBlank(value[r.key])).map((r) => r.key);
          if (missing.length) {
            errors[key] = problem('validation_incomplete_matrix', `missing row(s): ${missing.join(', ')}`);
          }
        }
        break;
      }

      case 'email': {
        if (typeof value !== 'string' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim())) {
          errors[key] = problem('validation_invalid_email', 'expected a valid email address');
          break;
        }
        const address = value.trim().toLowerCase();
        // Diverted away from the response entirely; see submitResponse.
        if (question.role === 'report_email') email = address;
        else add({ value_text: address });
        break;
      }

      default:
        errors[key] = problem('validation_unsupported_type', `unsupported question type "${question.type}"`);
    }
  }

  const failed = Object.keys(errors);
  if (failed.length) {
    const data = {};
    for (const key of failed) data[key] = new ValidationError(errors[key].code, errors[key].message);
    throw new BadRequestError('The submission did not validate.', data);
  }
  return { rows: rows, email: email };
}

function submitResponse(edition, rows, email, source) {
  let responseId = '';

  const revision = revisionOf(edition);
  ensureSnapshot(edition, revision);

  $app.runInTransaction((tx) => {
    const response = new Record(tx.findCollectionByNameOrId('responses'));
    response.set('edition', edition.edition);
    response.set('schema_version', edition.version);
    response.set('schema_hash', revision.hash);
    response.set('source', source);
    tx.save(response);
    responseId = response.id;

    const answersCollection = tx.findCollectionByNameOrId('answers');
    for (const row of rows) {
      const answer = new Record(answersCollection);
      answer.set('response', response.id);
      answer.set('edition', edition.edition);
      answer.set('question_key', row.question_key);
      answer.set('row_key', row.row_key);
      answer.set('value_key', row.value_key);
      answer.set('value_text', row.value_text);
      if (row.value_number !== null) answer.set('value_number', row.value_number);
      tx.save(answer);
    }

  });

  if (email) {
    try {
      addSubscriber(edition.edition, email);
    } catch (err) {
      // The response is already stored, so the address is dropped rather than
      // failing the submit. Logged without it: the request log is readable.
      $app.logger().error('failed to record a report subscriber', 'edition', edition.edition);
    }
  }

  return responseId;
}

/**
 * Written after the response transaction closes and with no timestamp: as a
 * pair the two rows land milliseconds apart and a nearest-match join
 * re-identifies every subscriber. Row order still follows response order, so
 * this collection stays out of any export. See backend/README.md.
 */
function addSubscriber(code, email) {
  try {
    $app.findFirstRecordByFilter(
      'report_subscribers',
      'email = {:email} && edition = {:edition}',
      { email: email, edition: code },
    );
    return;
  } catch (err) {
    // not found, so record it
  }

  const subscriber = new Record($app.findCollectionByNameOrId('report_subscribers'));
  subscriber.set('email', email);
  subscriber.set('edition', code);
  $app.save(subscriber);
}

module.exports = {
  loadEdition,
  listEditions,
  allQuestions,
  isVisible,
  revisionOf,
  buildRows,
  submitResponse,
};
