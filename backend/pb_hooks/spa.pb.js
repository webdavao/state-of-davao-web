/// <reference path="../pb_data/types.d.ts" />

// Replaces --indexFallback, which answers every unmatched path with index.html
// and a 200. Registering '/{path...}' shadows PocketBase's static route
// entirely, so without the $apis.static call below every asset 404s.

routerUse((e) => {
  const path = e.request.url.path;
  if (path === '/_' || path.startsWith('/_/') || path.startsWith('/api/')) {
    e.response.header().set('X-Robots-Tag', 'noindex, nofollow');
  }
  return e.next();
});

routerAdd('GET', '/{path...}', (e) => {
  const dir = `${__hooks}/../pb_public`;
  try {
    return $apis.static($os.dirFS(dir), false)(e);
  } catch {
    const path = e.request.pathValue('path');
    if (path.startsWith('api/')) throw new NotFoundError();

    // Must match frontend/src/routes/: anything missing here 404s on a page
    // that exists.
    const known = path === '' || path === 'survey';
    return e.html(known ? 200 : 404, toString($os.readFile(`${dir}/index.html`)));
  }
});
