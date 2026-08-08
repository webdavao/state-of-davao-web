/// <reference path="../pb_data/types.d.ts" />

// `schema_version` is hand-typed and so cannot identify the revision a
// respondent saw: 2026 ran "2026.1" across edits that added a question and
// retired an option key. `schema_hash` is derived, and `schema_snapshots` keeps
// the instrument each hash stands for.
//
// `report_subscribers.created` was written in the same transaction as the
// response, so the two timestamps landed milliseconds apart and a nearest-match
// join re-identified every subscriber.

migrate(
  (app) => {
    const responses = app.findCollectionByNameOrId('responses');
    responses.fields.add(
      new TextField({
        name: 'schema_hash',
        // Rows written before this migration have no recorded revision.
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
          // Whatever the file claimed at the time. `hash` is the identity.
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
          // Explicit: 0 is not "no limit", PocketBase reads it as the 5000 cap.
          max: 2000000,
          // Text rather than a json field, which would round-trip through the
          // encoder and no longer reproduce `hash`.
        },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX `idx_snapshots_edition_hash` ON `schema_snapshots` (`edition`, `hash`)',
      ],
    });
    app.save(snapshots);

    // Does not move the rows: physical order is still arrival order, which is
    // why the collection stays out of exports.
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
