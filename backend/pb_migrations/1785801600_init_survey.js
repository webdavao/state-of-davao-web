/// <reference path="../pb_data/types.d.ts" />

// Answers only: questions live in backend/schema/<edition>.json, and rows are
// keyed by the stable keys from those files. Every collection is superuser-only
// over REST; public writes go through POST /api/survey/submit.

migrate(
  (app) => {
    const responses = new Collection({
      type: 'base',
      name: 'responses',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          type: 'text',
          name: 'edition',
          required: true,
          max: 32,
          // Code as it appears in schema/<edition>.json, e.g. "2025".
        },
        {
          type: 'text',
          name: 'schema_version',
          required: true,
          max: 32,
        },
        {
          type: 'text',
          name: 'source',
          required: false,
          max: 32,
          // e.g. "web". Never an IP, user agent or account.
        },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      indexes: ['CREATE INDEX `idx_responses_edition` ON `responses` (`edition`)'],
    });
    app.save(responses);

    const answers = new Collection({
      type: 'base',
      name: 'answers',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          type: 'relation',
          name: 'response',
          required: true,
          collectionId: app.findCollectionByNameOrId('responses').id,
          cascadeDelete: true,
          maxSelect: 1,
        },
        {
          type: 'text',
          name: 'edition',
          required: true,
          max: 32,
          // Denormalised from the parent so cross-edition aggregates need no join.
        },
        {
          type: 'text',
          name: 'question_key',
          required: true,
          max: 64,
        },
        {
          type: 'text',
          name: 'row_key',
          required: false,
          max: 64,
          // Matrix row, e.g. "react" for frontend_frameworks. Empty otherwise.
        },
        {
          type: 'text',
          name: 'value_key',
          required: false,
          max: 64,
          // One row per selected option, so a multi-select yields several rows.
        },
        {
          type: 'text',
          name: 'value_text',
          required: false,
          max: 5000,
        },
        {
          type: 'number',
          name: 'value_number',
          required: false,
        },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      indexes: [
        'CREATE INDEX `idx_answers_response` ON `answers` (`response`)',
        'CREATE INDEX `idx_answers_analysis` ON `answers` (`edition`, `question_key`, `value_key`)',
        'CREATE INDEX `idx_answers_matrix` ON `answers` (`edition`, `question_key`, `row_key`, `value_key`)',
        'CREATE UNIQUE INDEX `idx_answers_unique` ON `answers` (`response`, `question_key`, `row_key`, `value_key`)',
      ],
    });
    app.save(answers);

    // No relation to responses, on purpose: a report address must not be
    // joinable back to that person's answers.
    const subscribers = new Collection({
      type: 'base',
      name: 'report_subscribers',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { type: 'email', name: 'email', required: true },
        { type: 'text', name: 'edition', required: true, max: 32 },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX `idx_subscribers_email_edition` ON `report_subscribers` (`email`, `edition`)',
      ],
    });
    app.save(subscribers);
  },
  (app) => {
    for (const name of ['answers', 'report_subscribers', 'responses']) {
      try {
        app.delete(app.findCollectionByNameOrId(name));
      } catch {
        // already gone
      }
    }
  },
);
