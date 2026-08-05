/// <reference path="../../pb_data/types.d.ts" />

// Shared survey logic.
//
// PocketBase runs each route handler in its own isolated JS runtime, so a
// handler cannot close over anything defined at the top of the hook file. All
// shared code therefore lives here and is pulled in with require() *inside*
// each handler. require() caches per runtime, so the schema files are read once
// per pooled VM rather than once per request. See the project docs.

const SCHEMA_DIR = `${__hooks}/../schema`;

// --- schema loading -------------------------------------------------------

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

// --- validation -----------------------------------------------------------

// A question is asked only when its showWhen condition holds. Skipped questions
// are never required and must not carry an answer.
function isVisible(question, answers) {
  if (!question.showWhen) return true;
  return answers[question.showWhen.question] === question.showWhen.equals;
}

const isBlank = (v) => v === undefined || v === null || v === '';

// Collected as plain objects and only turned into ValidationError instances at
// throw time: PocketBase rewrites anything else in an error's data payload into
// a generic "Invalid value.", which would hide the per-question reason.
const problem = (code, message) => ({ code: code, message: message });

// Reserved option key for a write-in answer. A schema must not define an option
// with this key; the guard in buildRows enforces that.
const OTHER_KEY = 'other';
// Joined with "__" rather than "." because react-hook-form reads a dot as a
// nested path: "languages.other" onto an array answer is silently dropped.
const OTHER_SUFFIX = '__other';
const OTHER_MAX = 200;

/**
 * Validates the free text that accompanies a selected "other".
 *
 * Returns { text } when acceptable, or { error } describing what is wrong.
 * Shared by single_choice and multi_choice so the two cannot drift.
 */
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

// Turns a payload into flat answer rows, or throws BadRequestError listing the
// per-question problems. Pure: no database work happens here.
function buildRows(edition, answers) {
  const rows = [];
  const errors = {};
  let email = null;

  const questions = allQuestions(edition);
  // A question with allowOther accepts a second payload entry, "<key>__other",
  // carrying what the respondent typed. It is a sibling rather than part of the
  // answer itself so a multi-select stays a plain array of option keys.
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
      // Consent is a gate, not an ordinary question. Enforced by role rather
      // than by the required flag, so that making the rest of the survey
      // optional — or a later edit to this edition — cannot switch it off by
      // accident and let unconsented responses through.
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
        // Consent must be affirmative, not merely present.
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
        // Stored as value_key "other" with the text alongside, so counting by
        // option still works and the write-ins are readable in one query.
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
        // Only checked when the question was answered at all — the question
        // itself stays skippable, but a partial answer is not a valid one.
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
        // role decides where it lands. The report address is diverted away from
        // the response entirely (see submitResponse); any other email question
        // is stored like normal text.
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

// --- persistence ----------------------------------------------------------

function submitResponse(edition, rows, email, source) {
  let responseId = '';

  $app.runInTransaction((tx) => {
    const response = new Record(tx.findCollectionByNameOrId('responses'));
    response.set('edition', edition.edition);
    response.set('schema_version', edition.version);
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

    // Deliberately unlinked from the response: an address given to receive the
    // report must not be joinable back to that person's answers. Re-submitting
    // a known address is a no-op rather than an error.
    if (email) {
      let existing = null;
      try {
        existing = tx.findFirstRecordByFilter(
          'report_subscribers',
          'email = {:email} && edition = {:edition}',
          { email: email, edition: edition.edition },
        );
      } catch (err) {
        existing = null; // not found
      }
      if (!existing) {
        const subscriber = new Record(tx.findCollectionByNameOrId('report_subscribers'));
        subscriber.set('email', email);
        subscriber.set('edition', edition.edition);
        tx.save(subscriber);
      }
    }
  });

  return responseId;
}

module.exports = {
  loadEdition,
  listEditions,
  allQuestions,
  isVisible,
  buildRows,
  submitResponse,
};
