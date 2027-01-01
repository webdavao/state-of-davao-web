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

	editionsFS := fstest.MapFS{
		"2026/v1/manifest.json": {Data: []byte(`{
			"title": "State of Davao Web 2026",
			"publishedAt": "2026-08-01",
			"fieldworkLabel": "May–June 2026",
			"verifiedResponses": 140,
			"license": { "name": "CC BY 4.0", "url": "https://creativecommons.org/licenses/by/4.0/" }
		}`)},
		"2026/v1/report.json":    {Data: []byte(`{"version":"v1","summary":"test"}`)},
		"2026/v1/report.md":      {Data: []byte("# Report 2026\n")},
		"2026/v1/aggregates.csv": {Data: []byte("q,o,n\nlang,js,99\n")},
	}

	outDir := filepath.Join(t.TempDir(), "archive")
	cfg := prerenderConfig{
		OutDir:     outDir,
		Origin:     "https://state.webdavao.org",
		SchemaDir:  filepath.Join("..", "..", "backend", "schema"),
		PublicFS:   publicFS,
		EditionsFS: editionsFS,
	}
	if err := runPrerender(context.Background(), cfg); err != nil {
		t.Fatalf("runPrerender: %v", err)
	}

	// Verify prerendered HTML pages.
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

	// Verify companion static archive files.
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
