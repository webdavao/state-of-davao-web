/// <reference path="../pb_data/types.d.ts" />

// Provenance and anonymity fixes. Both only surface at analysis time, by which
// point the data is collected and neither is recoverable.
//
// `schema_version` cannot record which revision of the instrument a respondent
// saw, because it is hand-typed: the 2026 edition ran "2026.1" across edits that
// added a question and retired an option key from `heard_about`. Without that,
// a blank answer cannot be told apart from a question that did not exist yet,
// and a stored option key can decode to nothing. `schema_hash` is derived, and
// `schema_snapshots` keeps the instrument each hash stands for.
//
// `report_subscribers.created` re-identified everyone who asked for the report:
// the row was written in the same transaction as the response, so the two
// timestamps landed milliseconds apart and a nearest-match join undid the
// anonymity the collection is kept separate to protect.

migrate(
  (app) => {
    const responses = app.findCollectionByNameOrId('responses');
    responses.fields.add(
      new TextField({
        name: 'schema_hash',
        // Not required: rows written before this migration genuinely have no
        // recorded revision, and guessing one would be worse than a blank.
        required: false,
        max: 64,
      }),
    );
    app.save(responses);

    const snapshots = new Collection({
      type: 'base',
      name: 'schema_snapshots',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { type: 'text', name: 'edition', required: true, max: 32 },
        {
          type: 'text',
          name: 'version',
          required: false,
          max: 32,
          // Whatever the file claimed at the time. Kept for reading, not for
          // identity: hash is what responses are keyed by.
        },
        {
          type: 'text',
          name: 'hash',
          required: true,
          max: 64,
          // sha256 of `schema`, so a snapshot verifies itself.
        },
        {
          type: 'text',
          name: 'schema',
          required: true,
          // A whole edition file. Explicit, because 0 on a text field is not
          // "no limit" — PocketBase reads it as the default cap of 5000.
          max: 2000000,
          // Stored as the canonical JSON text that was hashed rather than as a
          // json field, so re-running the hash over it reproduces `hash`. A
          // json field would round-trip through the encoder and could not.
        },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX `idx_snapshots_edition_hash` ON `schema_snapshots` (`edition`, `hash`)',
      ],
    });
    app.save(snapshots);

    // Dropping the column does not move the rows it described: physical order
    // is arrival order, which is the response order. The collection stays out
    // of exports for that reason.
    const subscribers = app.findCollectionByNameOrId('report_subscribers');
    subscribers.fields.removeByName('created');
    app.save(subscribers);
  },
  (app) => {
    const responses = app.findCollectionByNameOrId('responses');
    responses.fields.removeByName('schema_hash');
    app.save(responses);

    try {
      app.delete(app.findCollectionByNameOrId('schema_snapshots'));
    } catch {
      // already gone
    }

    const subscribers = app.findCollectionByNameOrId('report_subscribers');
    subscribers.fields.add(new AutodateField({ name: 'created', onCreate: true }));
    app.save(subscribers);
  },
);
