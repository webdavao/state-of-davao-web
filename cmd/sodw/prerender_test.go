package main

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/nedpals/pbssr"
)

func syntheticReportsFS() fstest.MapFS {
	return fstest.MapFS{
		"2026/data/v1/manifest.json": {Data: []byte(`{
			"title": "State of Davao Web 2026",
			"publishedAt": "2026-08-01",
			"fieldworkLabel": "May–June 2026",
			"verifiedResponses": 140,
			"license": { "name": "CC BY 4.0", "url": "https://creativecommons.org/licenses/by/4.0/" }
		}`)},
		"2026/data/v1/report.json":    {Data: []byte(`{"version":"v1","summary":"test"}`)},
		"2026/data/v1/report.md":      {Data: []byte("# Report 2026\n")},
		"2026/data/v1/aggregates.csv": {Data: []byte("q,o,n\nlang,js,99\n")},
	}
}

func TestRunPrerenderExportsPagesAndCompanionArchive(t *testing.T) {
	publicFS := fstest.MapFS{
		"client/index.html":    {Data: []byte(`<!doctype html><html><body><div id="root"></div></body></html>`)},
		"client/assets/app.js": {Data: []byte(`console.log("prerendered");`)},
		"server/ssr/entry-server.cjs": {Data: []byte(`
globalThis.__PB_SSR__ = {
  async fetch(request, context) {
    const url = new URL(request.url);
    const res = await fetch('/api/results/editions');
    const data = await res.json();
    let detail = '';
    if (url.pathname === '/2026/') {
      const r2 = await fetch('/api/results/2026');
      const d2 = await r2.json();
      detail = 'latest=' + d2.latestVersion;
    }
    const marker = 'path=' + url.pathname + ' count=' + data.editions.length + (detail ? ' ' + detail : '');
    return new Response(context.template.replace('<div id="root"></div>', '<div id="root">' + marker + '</div>'), {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=300'
      }
    });
  }
};
`)},
		pbssr.SSRManifestPath: {Data: []byte(`{"version":2,"kind":"ssr","clientDir":"client","entry":"server/ssr/entry-server.cjs","global":"__PB_SSR__","template":"client/index.html"}`)},
	}

	outDir := filepath.Join(t.TempDir(), "archive")
	cfg := prerenderConfig{
		OutDir:    outDir,
		Origin:    "https://state.webdavao.org",
		SchemaDir: filepath.Join("..", "..", "backend", "schema"),
		PublicFS:  publicFS,
		ReportsFS: syntheticReportsFS(),
	}
	if err := runPrerender(context.Background(), cfg); err != nil {
		t.Fatalf("runPrerender: %v", err)
	}

	checks := map[string]string{
		"index.html":           "path=/ count=1",
		"editions/index.html":  "path=/editions/ count=1",
		"2026/index.html":      "path=/2026/ count=1 latest=v1",
		"2026/data/index.html": "path=/2026/data/ count=1",
	}
	for rel, want := range checks {
		b, err := os.ReadFile(filepath.Join(outDir, rel))
		if err != nil {
			t.Fatalf("read %s: %v", rel, err)
		}
		if !strings.Contains(string(b), want) {
			t.Fatalf("%s missing %q:\n%s", rel, want, string(b))
		}
	}

	for _, rel := range []string{
		"assets/app.js",
		"data/2026/v1/aggregates.csv",
		"data/2026/v1/manifest.json",
		"data/2026/latest/manifest.json",
		"2026/report.md",
		"llms.txt",
		"sitemap.xml",
	} {
		if _, err := os.Stat(filepath.Join(outDir, rel)); err != nil {
			t.Fatalf("expected exported file %s: %v", rel, err)
		}
	}
}

func TestRunPrerenderEditionFreezeMode(t *testing.T) {
	templateHTML := `<!doctype html>
<html>
<head>
  <link rel="icon" href="/favicon.ico" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="stylesheet" href="/assets/app.css" />
  <meta property="og:image" content="https://state.webdavao.org/brand/og.png" />
  <script type="module" src="/assets/app.js"></script>
</head>
<body>
  <div id="root"></div>
</body>
</html>`

	publicFS := fstest.MapFS{
		"client/index.html": {Data: []byte(templateHTML)},
		"client/favicon.ico": {Data: []byte("ico")},
		"client/icon-192.png": {Data: []byte("png192")},
		"client/manifest.webmanifest": {Data: []byte(`{
			"name": "State of Davao Web",
			"start_url": "/",
			"scope": "/",
			"icons": [{ "src": "/icon-192.png", "type": "image/png" }]
		}`)},
		"client/robots.txt":               {Data: []byte("User-agent: *\n")},
		"client/sitemap.xml":              {Data: []byte("<urlset></urlset>")},
		"client/brand/mark.svg":           {Data: []byte("<svg></svg>")},
		"client/assets/app.css":           {Data: []byte(`@font-face{src:url(/assets/font.woff2)} .bg{background:url(../brand/mark.svg)}`)},
		"client/assets/font.woff2":        {Data: []byte("wOF2")},
		"client/assets/app.js":            {Data: []byte(`import "./chunk.js"; const deps = ["assets/lazy.js"]; const icon = "/brand/mark.svg"; console.log(deps, icon);`)},
		"client/assets/chunk.js":          {Data: []byte(`var e=function(e){return` + "`/`" + `+e};export{e as assetsURL};`)},
		"client/assets/lazy.js":           {Data: []byte(`export const lazy = true;`)},
		"client/assets/unused-extra.txt":  {Data: []byte("should not be copied")},
		"frontend-manifest.json":          {Data: []byte(`{"liveEditions":["2026"]}`)},
		"server/ssr/entry-server.cjs": {Data: []byte(`
globalThis.__PB_SSR__ = {
  async fetch(request, context) {
    const url = new URL(request.url);
    const body = '<div id="root">' +
      'frozen-route=' + url.pathname +
      ' <a href="/">home</a>' +
      ' <a href="/editions">editions</a>' +
      ' <a href="/2026">2026</a>' +
      ' <a href="/2026/data">data</a>' +
      ' <a href="/2026/report.md">md</a>' +
      ' <a href="/api/results/2026">api</a>' +
      ' <a href="/data/2026/latest/aggregates.csv">csv</a>' +
      ' <a href="/llms.txt">llms</a>' +
      ' <a href="/survey">survey</a>' +
      ' <a href="/robots.txt">robots</a>' +
      '</div>';
    return new Response(context.template.replace('<div id="root"></div>', body), {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=300'
      }
    });
  }
};
`)},
		pbssr.SSRManifestPath: {Data: []byte(`{"version":2,"kind":"ssr","clientDir":"client","entry":"server/ssr/entry-server.cjs","global":"__PB_SSR__","template":"client/index.html"}`)},
	}

	reportDir := t.TempDir()
	// Pre-populate a stale file in target site dir to verify atomic replacement cleans it out.
	staleFile := filepath.Join(reportDir, "2026", "site", "stale.txt")
	if err := os.MkdirAll(filepath.Dir(staleFile), 0o755); err != nil {
		t.Fatalf("mkdir stale: %v", err)
	}
	if err := os.WriteFile(staleFile, []byte("old"), 0o644); err != nil {
		t.Fatalf("write stale: %v", err)
	}

	cfg := prerenderConfig{
		Edition:   "2026",
		ReportsDir: reportDir,
		Origin:    "https://state.webdavao.org",
		SchemaDir: filepath.Join("..", "..", "backend", "schema"),
		PublicFS:  publicFS,
		ReportsFS: syntheticReportsFS(),
	}
	if err := runPrerender(context.Background(), cfg); err != nil {
		t.Fatalf("runPrerender freeze: %v", err)
	}

	outDir := filepath.Join(reportDir, "2026", "site")
	if _, err := os.Stat(staleFile); !os.IsNotExist(err) {
		t.Fatalf("stale.txt should have been removed by atomic replace")
	}

	// Verify frozen HTML pages rewritten asset URLs and preserved routes/API/external URLs.
	for rel, marker := range map[string]string{
		"index.html":      "frozen-route=/2026/",
		"data/index.html": "frozen-route=/2026/data/",
	} {
		b, err := os.ReadFile(filepath.Join(outDir, rel))
		if err != nil {
			t.Fatalf("read %s: %v", rel, err)
		}
		html := string(b)
		for _, want := range []string{
			marker,
			`href="/2026/_assets/favicon.ico"`,
			`href="/2026/_assets/manifest.webmanifest"`,
			`href="/2026/_assets/assets/app.css"`,
			`src="/2026/_assets/assets/app.js"`,
			`content="https://state.webdavao.org/brand/og.png"`,
			`href="/"`,
			`href="/editions"`,
			`href="/2026"`,
			`href="/2026/data"`,
			`href="/2026/report.md"`,
			`href="/api/results/2026"`,
			`href="/data/2026/latest/aggregates.csv"`,
			`href="/llms.txt"`,
			`href="/survey"`,
			`href="/robots.txt"`,
		} {
			if !strings.Contains(html, want) {
				t.Fatalf("%s missing %q:\n%s", rel, want, html)
			}
		}
	}

	// Verify transitive assets were copied and rewritten.
	for _, rel := range []string{
		"_assets/favicon.ico",
		"_assets/icon-192.png",
		"_assets/manifest.webmanifest",
		"_assets/brand/mark.svg",
		"_assets/assets/app.css",
		"_assets/assets/font.woff2",
		"_assets/assets/app.js",
		"_assets/assets/chunk.js",
		"_assets/assets/lazy.js",
	} {
		if _, err := os.Stat(filepath.Join(outDir, rel)); err != nil {
			t.Fatalf("expected frozen asset %s: %v", rel, err)
		}
	}
	for _, forbidden := range []string{
		"_assets/assets/unused-extra.txt",
		"_assets/robots.txt",
		"_assets/sitemap.xml",
		"_assets/frontend-manifest.json",
		"editions/index.html",
	} {
		if _, err := os.Stat(filepath.Join(outDir, forbidden)); !os.IsNotExist(err) {
			t.Fatalf("unexpected file %s in frozen site", forbidden)
		}
	}

	css, err := os.ReadFile(filepath.Join(outDir, "_assets/assets/app.css"))
	if err != nil || !strings.Contains(string(css), "url(/2026/_assets/assets/font.woff2)") {
		t.Fatalf("css rewrite failed: err=%v body=%s", err, string(css))
	}
	js, err := os.ReadFile(filepath.Join(outDir, "_assets/assets/app.js"))
	if err != nil || !strings.Contains(string(js), `"/2026/_assets/brand/mark.svg"`) || !strings.Contains(string(js), `"/2026/_assets/assets/lazy.js"`) {
		t.Fatalf("js rewrite failed: err=%v body=%s", err, string(js))
	}
	chunk, err := os.ReadFile(filepath.Join(outDir, "_assets/assets/chunk.js"))
	if err != nil || !strings.Contains(string(chunk), `function(e){return e.startsWith("/")?e:"/"+e}`) {
		t.Fatalf("preload helper rewrite failed: err=%v body=%s", err, string(chunk))
	}
	manifest, err := os.ReadFile(filepath.Join(outDir, "_assets/manifest.webmanifest"))
	if err != nil || !strings.Contains(string(manifest), `"/2026/_assets/icon-192.png"`) || !strings.Contains(string(manifest), `"start_url": "/"`) {
		t.Fatalf("manifest rewrite failed: err=%v body=%s", err, string(manifest))
	}
}
