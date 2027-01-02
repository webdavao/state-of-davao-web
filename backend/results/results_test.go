package results_test

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/webdavao/state-of-davao-web/backend/results"
)

func syntheticReportsFS() fstest.MapFS {
	return fstest.MapFS{
		".gitkeep": {},
		"2026/data/v1/manifest.json": {Data: []byte(`{
			"title": "State of Davao Web 2026",
			"publishedAt": "2026-08-01",
			"fieldworkLabel": "May–June 2026",
			"verifiedResponses": 140,
			"license": { "name": "CC BY 4.0", "url": "https://creativecommons.org/licenses/by/4.0/" }
		}`)},
		"2026/data/v1/report.json":    {Data: []byte(`{"version":"v1","highlights":["initial"]}`)},
		"2026/data/v1/report.md":      {Data: []byte("# Report v1\n")},
		"2026/data/v1/aggregates.csv": {Data: []byte("question,option,count\nlang,js,100\n")},
		"2026/data/v1/codebook.json":  {Data: []byte(`{"questions":[]}`)},
		"2026/data/v1/methodology.md": {Data: []byte("# Methodology\n")},
		"2026/data/v1/disclosure.md":  {Data: []byte("# Disclosure\n")},
		"2026/data/v1/README.md":      {Data: []byte("# README\n")},
		"2026/data/v1/secret.csv":     {Data: []byte("must-not-serve\n")},

		"2026/data/v2/manifest.json": {Data: []byte(`{
			"title": "State of Davao Web 2026",
			"publishedAt": "2026-08-15",
			"fieldworkLabel": "May–June 2026",
			"verifiedResponses": 142,
			"license": { "name": "CC BY 4.0", "url": "https://creativecommons.org/licenses/by/4.0/" }
		}`)},
		"2026/data/v2/report.json": {Data: []byte(`{"version":"v2","highlights":["updated"]}`)},
		"2026/data/v2/report.md":   {Data: []byte("# Report v2\n")},

		"2026/data/v10/manifest.json": {Data: []byte(`{
			"title": "State of Davao Web 2026",
			"publishedAt": "2026-09-01",
			"fieldworkLabel": "May–June 2026",
			"verifiedResponses": 145,
			"license": { "name": "CC BY 4.0", "url": "https://creativecommons.org/licenses/by/4.0/" }
		}`)},
		"2026/data/v10/report.json": {Data: []byte(`{"version":"v10","highlights":["numeric-sort"]}`)},
		"2026/data/v10/report.md":   {Data: []byte("# Report v10\n")},

		"2026/site/index.html":                  {Data: []byte(`<!doctype html><html><body>frozen 2026</body></html>`)},
		"2026/site/data/index.html":             {Data: []byte(`<!doctype html><html><body>frozen 2026 data</body></html>`)},
		"2026/site/_assets/assets/app.js":       {Data: []byte(`console.log("frozen");`)},
		"2026/site/_assets/assets/app.css":      {Data: []byte(`body{color:black}`)},
		"2026/site/_assets/assets/font.woff2":   {Data: []byte("wOF2")},
		"2026/site/_assets/brand/logo.svg":      {Data: []byte(`<svg></svg>`)},
		"2026/site/_assets/manifest.webmanifest": {Data: []byte(`{"name":"SODW"}`)},

		"2027/data/v1/manifest.json": {Data: []byte(`{
			"title": "State of Davao Web 2027",
			"publishedAt": "2027-08-01",
			"fieldworkLabel": "May–June 2027",
			"verifiedResponses": 200,
			"license": { "name": "CC BY 4.0", "url": "https://creativecommons.org/licenses/by/4.0/" }
		}`)},
		"2027/data/v1/report.json": {Data: []byte(`{"version":"v1","highlights":["2027"]}`)},
		"2027/data/v1/report.md":   {Data: []byte("# Report 2027\n")},

		// Invalid directories/releases that must be ignored:
		"2025/data/v0/manifest.json":     {Data: []byte(`{"title":"bad v0"}`)},
		"2025/data/v0/report.json":       {Data: []byte(`{}`)},
		"2025/data/v1/manifest.json":     {Data: []byte(`{not json`)},
		"2025/data/v1/report.json":       {Data: []byte(`{}`)},
		"2024/data/v1/manifest.json":     {Data: []byte(`{"title":"missing report"}`)},
		"notayear/data/v1/manifest.json": {Data: []byte(`{"title":"bad dir"}`)},
		"notayear/data/v1/report.json":   {Data: []byte(`{}`)},
		"2026/data/draft/manifest.json":  {Data: []byte(`{"title":"bad ver"}`)},
		"2026/data/draft/report.json":    {Data: []byte(`{}`)},
	}
}

func TestStoreEmptyReturnsEmptySlice(t *testing.T) {
	store := results.NewFSStore(fstest.MapFS{".gitkeep": {}})
	editions, err := store.ListEditions()
	if err != nil {
		t.Fatalf("ListEditions: %v", err)
	}
	if editions == nil || len(editions) != 0 {
		t.Fatalf("expected non-nil empty slice, got %#v", editions)
	}

	h := results.NewHandler(store, "https://state.webdavao.org")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/results/editions", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("GET /api/results/editions: %d %s", w.Code, w.Body.String())
	}
	if strings.TrimSpace(w.Body.String()) != `{"editions":[]}` {
		t.Fatalf("expected empty JSON array, got %s", w.Body.String())
	}

	nilEditions, err := results.NewFSStore(nil).ListEditions()
	if err != nil || nilEditions == nil || len(nilEditions) != 0 {
		t.Fatalf("nil store: got %#v, err=%v", nilEditions, err)
	}
}

func TestStoreDiscoverySortingAndFiltering(t *testing.T) {
	store := results.NewFSStore(syntheticReportsFS())
	editions, err := store.ListEditions()
	if err != nil {
		t.Fatalf("ListEditions: %v", err)
	}
	if len(editions) != 2 {
		t.Fatalf("got %d editions, want 2: %+v", len(editions), editions)
	}
	if editions[0].Edition != "2027" || editions[1].Edition != "2026" {
		t.Fatalf("expected descending editions [2027 2026], got [%s %s]", editions[0].Edition, editions[1].Edition)
	}

	got2027 := editions[0]
	if got2027.HasFrozenSite {
		t.Fatalf("2027 should not report HasFrozenSite=true")
	}

	got2026 := editions[1]
	wantVersions := []string{"v1", "v2", "v10"}
	if !reflect.DeepEqual(got2026.Versions, wantVersions) {
		t.Fatalf("2026 versions: got %v, want %v", got2026.Versions, wantVersions)
	}
	if got2026.LatestVersion != "v10" {
		t.Fatalf("2026 latestVersion: got %q, want v10", got2026.LatestVersion)
	}
	if got2026.FieldworkLabel != "May–June 2026" || got2026.VerifiedResponses != 145 || got2026.License.Name != "CC BY 4.0" {
		t.Fatalf("unexpected 2026 metadata: %+v", got2026)
	}
	if !got2026.HasFrozenSite {
		t.Fatalf("2026 should report HasFrozenSite=true")
	}
}

func TestStoreCanonicalManifestHasNoLegacyFallback(t *testing.T) {
	fsys := fstest.MapFS{
		"2026/data/v1/manifest.json": {Data: []byte(`{
			"title": "Legacy",
			"publishedAt": "2026-08-01",
			"fieldworkWindow": { "label": "May–June 2026" },
			"sample": { "verifiedResponses": 140 },
			"license": { "name": "CC BY 4.0", "url": "https://creativecommons.org/licenses/by/4.0/" }
		}`)},
		"2026/data/v1/report.json": {Data: []byte(`{"version":"v1"}`)},
	}
	editions, err := results.NewFSStore(fsys).ListEditions()
	if err != nil {
		t.Fatalf("ListEditions: %v", err)
	}
	if len(editions) != 1 {
		t.Fatalf("got %d editions, want 1", len(editions))
	}
	if editions[0].FieldworkLabel != "" || editions[0].VerifiedResponses != 0 {
		t.Fatalf("legacy nested manifest fields must not be read, got %+v", editions[0])
	}
}

func TestStoreFrozenSiteMethodsAndTraversalProtection(t *testing.T) {
	store := results.NewFSStore(syntheticReportsFS())

	if !store.HasFrozenSite("2026") {
		t.Fatalf("expected HasFrozenSite(2026)=true")
	}
	if store.HasFrozenSite("2027") || store.HasFrozenSite("bad") {
		t.Fatalf("expected HasFrozenSite false for 2027 and bad")
	}

	idx, err := store.ReadFrozenPage("2026", "")
	if err != nil || !strings.Contains(string(idx), "frozen 2026") {
		t.Fatalf("ReadFrozenPage(2026, \"\"): err=%v body=%q", err, string(idx))
	}
	dataPage, err := store.ReadFrozenPage("2026", "data")
	if err != nil || !strings.Contains(string(dataPage), "frozen 2026 data") {
		t.Fatalf("ReadFrozenPage(2026, \"data\"): err=%v body=%q", err, string(dataPage))
	}
	for _, tc := range []struct {
		edition string
		page    string
	}{
		{"2026", "other"},
		{"2026", "../data/v1/manifest.json"},
		{"2027", ""},
		{"bad", ""},
	} {
		if _, err := store.ReadFrozenPage(tc.edition, tc.page); !errors.Is(err, results.ErrNotFound) {
			t.Fatalf("ReadFrozenPage(%q, %q): got %v, want ErrNotFound", tc.edition, tc.page, err)
		}
	}

	assetCases := []struct {
		rel string
		ct  string
	}{
		{"assets/app.js", "text/javascript; charset=utf-8"},
		{"assets/app.css", "text/css; charset=utf-8"},
		{"assets/font.woff2", "font/woff2"},
		{"brand/logo.svg", "image/svg+xml"},
		{"manifest.webmanifest", "application/manifest+json; charset=utf-8"},
	}
	for _, tc := range assetCases {
		body, ct, err := store.ReadFrozenAsset("2026", tc.rel)
		if err != nil || len(body) == 0 || ct != tc.ct {
			t.Fatalf("ReadFrozenAsset(%q): err=%v len=%d ct=%q (want %q)", tc.rel, err, len(body), ct, tc.ct)
		}
	}

	for _, bad := range []string{
		"",
		"/",
		"/assets/app.js",
		"..",
		"../index.html",
		"../../data/v1/manifest.json",
		"assets/../assets/app.js",
		"assets\\app.js",
		"./assets/app.js",
		"assets//app.js",
		"assets/",
		"assets",
		"assets/missing.js",
	} {
		if _, _, err := store.ReadFrozenAsset("2026", bad); !errors.Is(err, results.ErrNotFound) {
			t.Fatalf("ReadFrozenAsset(2026, %q): got %v, want ErrNotFound", bad, err)
		}
	}
}

func TestHandlerEndpointsHeadersAndSecurity(t *testing.T) {
	h := results.NewHandler(results.NewFSStore(syntheticReportsFS()), "https://state.webdavao.org/")

	// 1. Edition payload defaults to latest and honors ?version=.
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/results/2026", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("GET /api/results/2026: %d %s", w.Code, w.Body.String())
	}
	var payload results.EditionPayload
	if err := json.Unmarshal(w.Body.Bytes(), &payload); err != nil {
		t.Fatalf("unmarshal payload: %v", err)
	}
	if payload.LatestVersion != "v10" || !strings.Contains(string(payload.Report), `"v10"`) {
		t.Fatalf("expected v10 payload, got %+v", payload)
	}

	w = httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/results/2026?version=v1", nil))
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"initial"`) {
		t.Fatalf("GET /api/results/2026?version=v1: %d %s", w.Code, w.Body.String())
	}

	for _, bad := range []string{"/api/results/2025", "/api/results/2026?version=v99", "/api/results/2026?version=../v1"} {
		w = httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, bad, nil))
		if w.Code != http.StatusNotFound {
			t.Fatalf("GET %s: got %d, want 404", bad, w.Code)
		}
	}

	// 2. /data/{edition}/{version}/{file} headers & allowlist.
	w = httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/data/2026/latest/report.md", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("GET /data/2026/latest/report.md: %d %s", w.Code, w.Body.String())
	}
	if got := w.Header().Get("Cache-Control"); got != "public, max-age=300" {
		t.Fatalf("latest Cache-Control=%q", got)
	}
	if got := w.Header().Get("Content-Location"); got != "/data/2026/v10/report.md" {
		t.Fatalf("latest Content-Location=%q", got)
	}
	if got := w.Header().Get("X-Content-Type-Options"); got != "nosniff" {
		t.Fatalf("X-Content-Type-Options=%q", got)
	}
	if got := w.Header().Get("Content-Type"); got != "text/markdown; charset=utf-8" {
		t.Fatalf("Content-Type=%q", got)
	}
	if strings.TrimSpace(w.Body.String()) != "# Report v10" {
		t.Fatalf("unexpected body: %q", w.Body.String())
	}

	w = httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/data/2026/v1/aggregates.csv", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("GET /data/2026/v1/aggregates.csv: %d %s", w.Code, w.Body.String())
	}
	if got := w.Header().Get("Cache-Control"); got != "public, max-age=31536000, immutable" {
		t.Fatalf("immutable Cache-Control=%q", got)
	}
	if got := w.Header().Get("Content-Type"); got != "text/csv; charset=utf-8" {
		t.Fatalf("csv Content-Type=%q", got)
	}

	for _, bad := range []string{
		"/data/2026/v1/secret.csv",
		"/data/2026/v1/..%2Fmanifest.json",
		"/data/2026/v0/manifest.json",
		"/data/2026/v99/manifest.json",
		"/data/notayear/v1/manifest.json",
	} {
		w = httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, bad, nil))
		if w.Code != http.StatusNotFound {
			t.Fatalf("GET %s: got %d, want 404", bad, w.Code)
		}
	}

	// 3. /{edition}/report.md
	w = httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/2026/report.md", nil))
	if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "text/markdown; charset=utf-8" || !strings.Contains(w.Body.String(), "# Report v10") {
		t.Fatalf("GET /2026/report.md: status=%d ct=%q body=%q", w.Code, w.Header().Get("Content-Type"), w.Body.String())
	}
	w = httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/2025/report.md", nil))
	if w.Code != http.StatusNotFound {
		t.Fatalf("GET /2025/report.md: got %d, want 404", w.Code)
	}

	// 4. /llms.txt
	w = httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/llms.txt", nil))
	if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "text/plain; charset=utf-8" {
		t.Fatalf("GET /llms.txt: %d %q", w.Code, w.Header().Get("Content-Type"))
	}
	llms := w.Body.String()
	for _, want := range []string{
		"webDavao / PWA Pilipinas",
		"CC BY 4.0",
		"https://state.webdavao.org/",
		"https://state.webdavao.org/editions",
		"https://state.webdavao.org/survey",
		"https://state.webdavao.org/2026",
		"https://state.webdavao.org/2026/report.md",
		"https://state.webdavao.org/2026/data",
		"https://state.webdavao.org/data/2026/latest/manifest.json",
		"https://state.webdavao.org/2027",
	} {
		if !strings.Contains(llms, want) {
			t.Fatalf("/llms.txt missing %q:\n%s", want, llms)
		}
	}

	// 5. /sitemap.xml
	w = httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/sitemap.xml", nil))
	if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "application/xml; charset=utf-8" {
		t.Fatalf("GET /sitemap.xml: %d %q", w.Code, w.Header().Get("Content-Type"))
	}
	sitemap := w.Body.String()
	for _, want := range []string{
		"<loc>https://state.webdavao.org/</loc>",
		"<loc>https://state.webdavao.org/editions</loc>",
		"<loc>https://state.webdavao.org/2026</loc>",
		"<loc>https://state.webdavao.org/2026/data</loc>",
		"<loc>https://state.webdavao.org/2027</loc>",
		"<loc>https://state.webdavao.org/2027/data</loc>",
	} {
		if !strings.Contains(sitemap, want) {
			t.Fatalf("/sitemap.xml missing %q:\n%s", want, sitemap)
		}
	}
}

func TestWriteStaticArchive(t *testing.T) {
	outDir := t.TempDir()
	store := results.NewFSStore(syntheticReportsFS())
	if err := results.WriteStaticArchive(outDir, store, "https://state.webdavao.org"); err != nil {
		t.Fatalf("WriteStaticArchive: %v", err)
	}

	for _, rel := range []string{
		"data/2026/v1/aggregates.csv",
		"data/2026/v10/manifest.json",
		"data/2026/latest/report.md",
		"2026/report.md",
		"2027/report.md",
		"llms.txt",
		"sitemap.xml",
	} {
		if _, err := os.Stat(filepath.Join(outDir, rel)); err != nil {
			t.Fatalf("expected archived file %s: %v", rel, err)
		}
	}
	if _, err := os.Stat(filepath.Join(outDir, "data/2026/v1/secret.csv")); !os.IsNotExist(err) {
		t.Fatalf("secret.csv must not be written to static archive")
	}
}
