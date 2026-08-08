/// <reference path="../pb_data/types.d.ts" />

// The limiter buckets by client IP, which behind Cloudflare is only visible
// through a proxy header: unset, every request carries the proxy's address and
// the whole internet shares one bucket. So the two settings ship together.
//
// CF-Connecting-IP rather than X-Forwarded-For, which Cloudflare appends to
// rather than overwrites: a forged XFF would buy a fresh bucket per request.
//
// Counters are held in memory and never written, so this does not reopen what
// 1785974400_no_request_ip_logging.js closed.

migrate(
  (app) => {
    const settings = app.settings();

    settings.trustedProxy.headers = ['CF-Connecting-IP'];
    settings.trustedProxy.useLeftmostIP = false;

    settings.rateLimits.enabled = true;
    settings.rateLimits.rules = [
      // One rule is ever applied, the first that matches, so this cannot be
      // paired with a shorter burst window on the same path. 30/hour is loose
      // because carrier CGNAT and one meetup's wifi share an address.
      { label: 'POST /api/survey/submit', maxRequests: 30, duration: 3600, audience: '' },
      { label: '*:auth', maxRequests: 2, duration: 3, audience: '' },
      { label: '*:create', maxRequests: 20, duration: 5, audience: '' },
      { label: '/api/batch', maxRequests: 3, duration: 1, audience: '' },
      // Prefix rules match in list order, not by specificity.
      { label: '/api/', maxRequests: 300, duration: 10, audience: '' },
    ];

    app.save(settings);
  },
  (app) => {
    const settings = app.settings();
    settings.rateLimits.enabled = false;
    settings.rateLimits.rules = [];
    settings.trustedProxy.headers = [];
    settings.trustedProxy.useLeftmostIP = false;
    app.save(settings);
  },
);
