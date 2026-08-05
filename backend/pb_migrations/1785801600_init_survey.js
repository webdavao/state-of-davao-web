/// <reference path="../pb_data/types.d.ts" />

// Survey storage for the State of Davao Web report.
//
// Questions deliberately do NOT live in the database — they are defined in
// backend/schema/<edition>.json and served straight from disk. The database
// only stores answers, keyed by the stable question/option keys from those
// files. That way a later edition can reword, reorder, add or drop questions
// without a schema migration, while answers that kept their key stay
// comparable across editions.
//
// Every collection is superuser-only over the REST API. Public writes go
// through POST /api/survey/submit (see pb_hooks/survey.pb.js), which validates
// against the edition schema before inserting.

migrate(
  (app) => {
    const responses = new Collection({
      type: 'base',
      name: 'responses',
      // No public access: a response row plus its answers is re-identifiable in
      // aggregate, so reads stay superuser-only.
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
          // Edition code as it appears in schema/<edition>.json, e.g. "2025".
        },
        {
          type: 'text',
          name: 'schema_version',
          required: true,
          max: 32,
          // Which revision of that edition the respondent actually saw, so
          // mid-run wording changes stay traceable.
        },
        {
          type: 'text',
          name: 'source',
          required: false,
          max: 32,
          // e.g. "web". Never anything that identifies a person: the survey
          // promises full anonymity, so no IP, user agent or account is kept.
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
          // Stable key from the edition schema, e.g. "monthly_salary_php".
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
          // Chosen option key for choice/matrix/boolean answers. One row per
          // selected option, so a multi-select yields several rows and
          // COUNT/GROUP BY works without unpacking arrays.
        },
        {
          type: 'text',
          name: 'value_text',
          required: false,
          max: 5000,
          // Free-text answers.
        },
        {
          type: 'number',
          name: 'value_number',
          required: false,
          // Numeric scales, so AVG()/percentiles work directly.
        },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      indexes: [
        'CREATE INDEX `idx_answers_response` ON `answers` (`response`)',
        // Drives the common aggregate: count by option, per question, per edition.
        'CREATE INDEX `idx_answers_analysis` ON `answers` (`edition`, `question_key`, `value_key`)',
        // Matrix breakdowns: count by column, per row, per question.
        'CREATE INDEX `idx_answers_matrix` ON `answers` (`edition`, `question_key`, `row_key`, `value_key`)',
        // A response cannot record the same option twice for the same question.
        'CREATE UNIQUE INDEX `idx_answers_unique` ON `answers` (`response`, `question_key`, `row_key`, `value_key`)',
      ],
    });
    app.save(answers);

    // Kept deliberately separate from responses, with no relation between them.
    // The survey promises anonymity, so an address collected for the report
    // mailing list must not be joinable back to that person's answers.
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
