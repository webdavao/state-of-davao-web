/// <reference path="../pb_data/types.d.ts" />

// PocketBase keeps its own request log, and it does not follow the rules the
// response records do: left on its defaults it stores a client IP for five days.
// `responses` carries a `created` timestamp, so a logged IP and a stored
// response line up on the same submit — one server logging one request, which is
// a far tighter join than the analytics one written up in frontend/README.md.
//
// Two days of retention still diagnoses a bad deploy, without keeping the one
// field that would undo the promise the consent copy makes.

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
