#!/usr/bin/env node
// Extracts the section/question structure of the "State of Davao Web" Fillout
// form into data/survey-schema.json.
//
// Two sources are combined:
//   1. The Fillout REST API (needs FILLOUT_API_KEY) — authoritative list of
//      questions, their ids, types and options. It returns a flat list with no
//      section grouping.
//   2. The published form's page snapshot on forms.fillout.com — carries the
//      step (section) layout, headings, descriptions and per-widget ordering
//      that the REST API leaves out.
//
// data/survey-schema.json has since been hand-corrected (placeholder titles and
// options that were left unfixed in Fillout) and is the source of truth for the
// PocketBase migration. This script will not overwrite it without --force; use
// --out to write a fresh extract somewhere else and diff it by hand.
//
// Usage: FILLOUT_API_KEY=... node scripts/extract-fillout.mjs [formId]
//                                  [--out <path>] [--force]

import { writeFile, mkdir, access } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const API_BASE = 'https://api.fillout.com/v1/api';
const PUBLIC_BASE = 'https://forms.fillout.com/t';
const DEFAULT_OUT = resolve(process.cwd(), 'data/survey-schema.json');

// Widget types that are layout/content rather than a question.
const CONTENT_TYPES = new Set([
  'Text', 'Paragraph', 'Image', 'Video', 'Divider', 'Embed', 'Alert', 'ThankYou',
]);
const IGNORED_TYPES = new Set(['Button']);

async function api(path) {
  const key = process.env.FILLOUT_API_KEY;
  if (!key) throw new Error('FILLOUT_API_KEY is not set');
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`GET ${path} -> ${res.status} ${await res.text()}`);
  return res.json();
}

async function fetchPublicTemplate(formId) {
  const res = await fetch(`${PUBLIC_BASE}/${formId}`);
  if (!res.ok) throw new Error(`GET public form -> ${res.status}`);
  const html = await res.text();
  const match = html.match(
    /<script id="__NEXT_DATA__" type="application\/json"[^>]*>([\s\S]*?)<\/script>/,
  );
  if (!match) throw new Error('could not find __NEXT_DATA__ in the public form page');
  const data = JSON.parse(match[1]);
  const template = data?.props?.pageProps?.flowSnapshot?.template;
  if (!template?.steps) throw new Error('public form snapshot has no steps');
  return template;
}

// Fillout wraps every editable value in a picker object. Text-ish fields nest
// the value as { logic: { value } }; plain booleans sit straight on `logic`.
function pick(field) {
  if (field == null || typeof field !== 'object') return null;
  const { logic } = field;
  if (logic == null) return null;
  if (typeof logic !== 'object') return logic;
  return logic.value ?? null;
}

const ENTITIES = {
  '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>',
  '&quot;': '"', '&#39;': "'", '&apos;': "'",
};

function htmlToText(html) {
  if (typeof html !== 'string' || html === '') return null;
  const text = html
    .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&[a-z]+;/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? entity)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text === '' ? null : text;
}

const byPosition = (a, b) =>
  (a.position?.row ?? 0) - (b.position?.row ?? 0) ||
  (a.position?.column ?? 0) - (b.position?.column ?? 0);

// Walks the step graph from firstStep. Steps chain either through their own
// nextStep or through the nextStep on their submit Button.
function orderSteps(template) {
  const { steps, firstStep } = template;
  const ordered = [];
  const seen = new Set();
  let current = firstStep;

  while (current && steps[current] && !seen.has(current)) {
    seen.add(current);
    ordered.push(steps[current]);
    current = nextStepId(steps[current]);
  }
  // Anything unreachable (orphaned steps) still gets emitted, in id order, so
  // the extract never silently drops a section.
  for (const id of Object.keys(steps).sort()) {
    if (!seen.has(id)) ordered.push(steps[id]);
  }
  return ordered;
}

function nextStepId(step) {
  if (step.nextStep?.defaultNextStep) return step.nextStep.defaultNextStep;
  const widgets = Object.values(step.template?.widgets ?? {});
  for (const widget of widgets.sort(byPosition).reverse()) {
    const next = widget.template?.nextStep?.defaultNextStep;
    if (next) return next;
  }
  return null;
}

function extractOptions(widget) {
  const statics = widget.template?.options?.staticOptions;
  if (!Array.isArray(statics)) return undefined;
  return statics.map((option) => ({
    id: option.id,
    label: htmlToText(pick(option.label)),
    value: pick(option.value),
  }));
}

// Show/hide rules look like:
//   { and: [ { "===": [ {var: "stepId['qId'].value"}, {pickerStringTemplate: {value: "Yes"}} ] } ] }
// Reduced to a flat, readable list; the raw logic is kept for anything exotic.
function extractVisibility(widget) {
  const logic = widget.template?.showOrHideCondition?.logic;
  const clauses = logic?.and;
  if (!Array.isArray(clauses) || clauses.length === 0) return undefined;

  const conditions = clauses.map((clause) => {
    const [operator, operands] = Object.entries(clause)[0] ?? [];
    const [left, right] = Array.isArray(operands) ? operands : [];
    const ref = typeof left?.var === 'string' ? left.var.match(/\['([^']+)'\]/) : null;
    return {
      questionId: ref?.[1] ?? null,
      operator: operator ?? null,
      value: right?.pickerStringTemplate?.value ?? right?.value ?? right ?? null,
    };
  });

  return {
    behavior: widget.template?.showOrHide === 'hide_when' ? 'hide' : 'show',
    conditions,
    raw: logic,
  };
}

function extractQuestion(widget, order) {
  const question = {
    id: widget.id,
    order,
    type: widget.type,
    title: htmlToText(pick(widget.template?.label)),
    description: htmlToText(pick(widget.template?.caption)),
    required: pick(widget.template?.required) === true,
  };
  const options = extractOptions(widget);
  if (options?.length) question.options = options;

  const min = pick(widget.template?.minValue);
  const max = pick(widget.template?.maxValue);
  if (min != null || max != null) question.scale = { min, max };

  // A Matrix is one widget on screen but the API reports each row as its own
  // question, keyed by the row id. Both views are kept.
  if (widget.type === 'Matrix') {
    question.multipleSelection = widget.template?.multipleSelection === true;
    question.rows = (widget.template?.rows ?? []).map((row) => ({
      id: row.id,
      label: htmlToText(pick(row.label)),
    }));
    question.columns = (widget.template?.columns ?? []).map((column) => ({
      id: column.id,
      label: htmlToText(pick(column.label)),
    }));
  }

  const visibility = extractVisibility(widget);
  if (visibility) question.visibility = visibility;

  if (!question.description) delete question.description;
  return question;
}

// Every question id the API can report for a widget: the widget's own id, plus
// a Matrix's row ids.
function questionIds(question) {
  return question.rows?.length ? question.rows.map((row) => row.id) : [question.id];
}

function extractContent(widget, order) {
  const block = { id: widget.id, order, type: widget.type };
  // Different content widgets keep their copy under different keys.
  const text = ['contents', 'title', 'richTitleText']
    .map((key) => htmlToText(pick(widget.template?.[key])))
    .find(Boolean);
  const subtitle = htmlToText(pick(widget.template?.richSubtitleText));
  const imageUrl = pick(widget.template?.imageUrl);
  if (text) block.text = text;
  if (subtitle) block.subtitle = subtitle;
  if (imageUrl) block.imageUrl = imageUrl;
  return block;
}

function extractSection(step, index) {
  const widgets = Object.values(step.template?.widgets ?? {}).sort(byPosition);
  const section = {
    id: step.id,
    order: index + 1,
    name: step.name,
    type: step.type, // cover | form | ending
    questions: [],
    content: [],
  };

  let order = 0;
  for (const widget of widgets) {
    if (IGNORED_TYPES.has(widget.type)) continue;
    order += 1;
    if (CONTENT_TYPES.has(widget.type)) {
      section.content.push(extractContent(widget, order));
    } else {
      section.questions.push(extractQuestion(widget, order));
    }
  }

  // The first Text block of a step is its on-screen heading; the prose that
  // follows it, up to the first question, is the section blurb.
  const heading = section.content.find((block) => block.type === 'Text' && block.text);
  if (heading) section.heading = heading.text;
  const firstQuestionOrder = section.questions[0]?.order ?? Infinity;
  const blurb = section.content
    .filter((b) => b.text && b.order < firstQuestionOrder && b.id !== heading?.id)
    .map((b) => b.text)
    .join('\n\n');
  if (blurb) section.description = blurb;

  return section;
}

function parseArgs(argv) {
  const options = { force: false, out: DEFAULT_OUT, formId: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--force') options.force = true;
    else if (arg === '--out') options.out = resolve(process.cwd(), argv[++i] ?? '');
    else if (!arg.startsWith('-')) options.formId = arg;
    else throw new Error(`unknown flag: ${arg}`);
  }
  return options;
}

const exists = (path) => access(path).then(() => true, () => false);

async function main() {
  const { force, out, formId: argFormId } = parseArgs(process.argv.slice(2));
  const outFile = out;

  // The checked-in schema carries manual corrections that this extract does not
  // reproduce, so clobbering it silently would lose work.
  if (!force && outFile === DEFAULT_OUT && (await exists(outFile))) {
    throw new Error(
      `${outFile} already exists and has hand-made corrections.\n` +
        'Re-run with --force to overwrite it, or --out <path> to write elsewhere and diff.',
    );
  }

  const formId = argFormId ?? process.env.FILLOUT_FORM_ID;
  let form = formId ? { formId } : null;

  if (!form) {
    const forms = await api('/forms');
    if (!forms.length) throw new Error('the API key has no forms');
    form = forms[0];
    if (forms.length > 1) {
      console.warn(`Multiple forms found, using "${form.name}". Pass a formId to pick another.`);
    }
  }

  const [meta, template] = await Promise.all([
    api(`/forms/${form.formId}`),
    fetchPublicTemplate(form.formId),
  ]);

  const sections = orderSteps(template).map(extractSection);
  const allQuestions = sections.flatMap((s) => s.questions);
  const answerIds = new Set(allQuestions.flatMap(questionIds));
  const missing = meta.questions.filter((q) => !answerIds.has(q.id)).map((q) => q.id);

  const schema = {
    formId: form.formId,
    name: meta.name,
    source: 'fillout',
    counts: {
      sections: sections.length,
      questions: allQuestions.length,
      answerFields: answerIds.size,
      apiQuestions: meta.questions.length,
    },
    sections,
  };

  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, `${JSON.stringify(schema, null, 2)}\n`);

  console.log(`Wrote ${outFile}`);
  console.log(`  ${sections.length} sections, ${allQuestions.length} questions, ${answerIds.size} answer fields`);
  if (missing.length) {
    console.warn(`  WARNING: ${missing.length} API question(s) not found in the layout: ${missing.join(', ')}`);
  }
  for (const section of sections) {
    console.log(`  ${String(section.order).padStart(2)}. ${section.name} (${section.type}) — ${section.questions.length} question(s)`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
