/// <reference path="../pb_data/types.d.ts" />

// Rate-limit notification signups separately from survey submissions so
// neither endpoint drains the other's bucket. Counters live in memory only,
// matching 1786147200_rate_limit_submissions.js.

const NOTIFY_RULE_LABEL = 'POST /api/survey/notify';

migrate(
  (app) => {
    const settings = app.settings();
    const existing = settings.rateLimits.rules || [];
    const filtered = [];
    for (let i = 0; i < existing.length; i++) {
      if (existing[i].label !== NOTIFY_RULE_LABEL) {
        filtered.push(existing[i]);
      }
    }

    const notifyRule = {
      label: NOTIFY_RULE_LABEL,
      maxRequests: 15,
      duration: 3600,
      audience: '',
    };

    const next = [];
    let inserted = false;
    for (let i = 0; i < filtered.length; i++) {
      if (!inserted && filtered[i].label === '/api/') {
        next.push(notifyRule);
        inserted = true;
      }
      next.push(filtered[i]);
    }
    if (!inserted) {
      next.unshift(notifyRule);
    }

    settings.rateLimits.rules = next;
    app.save(settings);
  },
  (app) => {
    const settings = app.settings();
    const existing = settings.rateLimits.rules || [];
    const next = [];
    for (let i = 0; i < existing.length; i++) {
      if (existing[i].label !== NOTIFY_RULE_LABEL) {
        next.push(existing[i]);
      }
    }
    settings.rateLimits.rules = next;
    app.save(settings);
  },
);
