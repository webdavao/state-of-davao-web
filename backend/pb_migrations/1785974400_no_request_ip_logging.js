/// <reference path="../pb_data/types.d.ts" />

// PocketBase's own request log defaults to keeping a client IP for five days,
// which joins to `responses.created` on the same submit.

migrate(
  (app) => {
    const settings = app.settings();
    settings.logs.logIP = false;
    settings.logs.maxDays = 2;
    app.save(settings);
  },
  (app) => {
    const settings = app.settings();
    settings.logs.logIP = true;
    settings.logs.maxDays = 5;
    app.save(settings);
  },
);
