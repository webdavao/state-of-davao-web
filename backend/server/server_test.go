package server

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"testing/fstest"

	"github.com/nedpals/pbssr"
	"github.com/pocketbase/dbx"
	"github.com/pocketbase/pocketbase"
	"github.com/pocketbase/pocketbase/apis"
	"github.com/pocketbase/pocketbase/core"

	sodw "github.com/webdavao/state-of-davao-web"
	"github.com/webdavao/state-of-davao-web/backend/survey"
)

func syntheticDistFS() fstest.MapFS {
	return fstest.MapFS{
		"client/index.html":    {Data: []byte(`<!doctype html><html><body><div id="root"></div></body></html>`)},
		"client/assets/app.js": {Data: []byte(`console.log("app");`)},
		"server/ssr/entry-server.cjs": {Data: []byte(`
globalThis.__PB_SSR__ = {
  async fetch(request, context) {
    const url = new URL(request.url);
    const r = await fetch('/api/survey/editions');
    const data = await r.json();
    if (url.pathname === '/api-check') {
      return new Response(context.template.replace('<div id="root"></div>', '<div id="root">editions=' + data.editions.length + '</div>'), {
        headers: { 'content-type': 'text/html; charset=utf-8' }
      });
    }
    return new Response(context.template.replace('<div id="root"></div>', '<div id="root">ssr:' + url.pathname + '</div>'), {
      headers: { 'content-type': 'text/html; charset=utf-8' }
    });
  }
};
`)},
		pbssr.SSRManifestPath: {Data: []byte(`{"version":2,"kind":"ssr","clientDir":"client","entry":"server/ssr/entry-server.cjs","global":"__PB_SSR__","template":"client/index.html"}`)},
	}
}

func syntheticReportsFS() fstest.MapFS {
	return fstest.MapFS{
		"2026/data/v1/manifest.json": {Data: []byte(`{
			"title": "State of Davao Web 2026",
			"publishedAt": "2026-08-01",
			"fieldworkLabel": "May–June 2026",
			"verifiedResponses": 140,
			"license": { "name": "CC BY 4.0", "url": "https://creativecommons.org/licenses/by/4.0/" }
		}`)},
		"2026/data/v1/report.json":    {Data: []byte(`{"version":"v1","highlights":["ok"]}`)},
		"2026/data/v1/report.md":      {Data: []byte("# State of Davao Web 2026\n")},
		"2026/data/v1/aggregates.csv": {Data: []byte("question,option,count\nlang,js,100\n")},
		"2026/site/index.html":        {Data: []byte(`<!doctype html><html><body>frozen:2026</body></html>`)},
		"2026/site/data/index.html":   {Data: []byte(`<!doctype html><html><body>frozen:2026/data</body></html>`)},
		"2026/site/_assets/app.js":    {Data: []byte(`console.log("frozen-2026");`)},
		"2026/site/_assets/style.css": {Data: []byte(`body{margin:0}`)},
	}
}

func newConfiguredTestServer(t *testing.T, dev bool) (*pocketbase.PocketBase, http.Handler, *atomic.Int64) {
	return newConfiguredTestServerCustom(t, dev, syntheticDistFS(), syntheticReportsFS(), nil)
}

func newConfiguredTestServerCustom(
	t *testing.T,
	dev bool,
	publicFS fstest.MapFS,
	reportsFS fstest.MapFS,
	liveEditions []string,
) (*pocketbase.PocketBase, http.Handler, *atomic.Int64) {
	t.Helper()
	t.Setenv("APP_ORIGIN", "")

	app := pocketbase.NewWithConfig(pocketbase.Config{
		DefaultDataDir:  t.TempDir(),
		DefaultDev:      dev,
		HideStartBanner: true,
	})
	t.Cleanup(func() {
		event := new(core.TerminateEvent)
		event.App = app
		_ = app.OnTerminate().Trigger(event, func(e *core.TerminateEvent) error {
			return e.App.ClearBootstrap()
		})
	})

	cfg := Config{
		PublicFS:        publicFS,
		ReportsFS:       reportsFS,
		LiveEditions:    liveEditions,
		SchemaDir:       filepath.Join("..", "schema"),
		MigrationsDir:   filepath.Join("..", "pb_migrations"),
		FallbackToShell: true,
		Dev:             dev,
	}
	if err := Configure(app, cfg); err != nil {
		t.Fatalf("Configure: %v", err)
	}

	var ssrRenders atomic.Int64
	app.OnServe().BindFunc(func(se *core.ServeEvent) error {
		se.Router.BindFunc(func(e *core.RequestEvent) error {
			if e.Request.URL.Path == "/api/survey/editions" && pbssr.IsSubrequest(e.Request) {
				ssrRenders.Add(1)
			}
			return e.Next()
		})
		return se.Next()
	})

	if err := app.Bootstrap(); err != nil {
		t.Fatalf("Bootstrap: %v", err)
	}
	if err := app.RunAllMigrations(); err != nil {
		t.Fatalf("RunAllMigrations: %v", err)
	}

	baseRouter, err := apis.NewRouter(app)
	if err != nil {
		t.Fatalf("apis.NewRouter: %v", err)
	}

	serveEvent := new(core.ServeEvent)
	serveEvent.App = app
	serveEvent.Router = baseRouter

	var mux http.Handler
	if err := app.OnServe().Trigger(serveEvent, func(e *core.ServeEvent) error {
		built, buildErr := e.Router.BuildMux()
		if buildErr != nil {
			return buildErr
		}
		mux = built
		return nil
	}); err != nil {
		t.Fatalf("OnServe: %v", err)
	}
	return app, mux, &ssrRenders
}

func doJSON(t *testing.T, mux http.Handler, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, req)
	return w
}

func TestMigrationsSurveyAPIAndHeaders(t *testing.T) {
	app, mux, _ := newConfiguredTestServer(t, false)

	// 1. Migrations created all collections and privacy/proxy settings.
	for _, name := range []string{"responses", "answers", "report_subscribers", "schema_snapshots"} {
		if _, err := app.FindCollectionByNameOrId(name); err != nil {
			t.Fatalf("missing collection %q: %v", name, err)
		}
	}
	subsCol, err := app.FindCollectionByNameOrId("report_subscribers")
	if err != nil {
		t.Fatalf("find report_subscribers: %v", err)
	}
	if subsCol.Fields.GetByName("created") != nil {
		t.Fatalf("report_subscribers must not have a created timestamp field")
	}
	if subsCol.Fields.GetByName("response") != nil {
		t.Fatalf("report_subscribers must not have a response relation")
	}
	if app.Settings().Logs.LogIP {
		t.Fatalf("expected logs.logIP == false")
	}
	if app.Settings().Logs.MaxDays > 2 {
		t.Fatalf("expected logs.maxDays <= 2, got %d", app.Settings().Logs.MaxDays)
	}
	gotHeaders := app.Settings().TrustedProxy.Headers
	if len(gotHeaders) != 1 || gotHeaders[0] != "CF-Connecting-IP" {
		t.Fatalf("expected trustedProxy.headers == [CF-Connecting-IP], got %v", gotHeaders)
	}

	// 2. X-Robots-Tag on /_/, /api/health, and unknown /api/ JSON 404.
	// Note: apis.NewRouter does not mount PocketBase's embedded admin UI (apis.Serve does),
	// so /_/ returns 404 in this unit harness while still proving the middleware runs on /_/.
	for _, tc := range []struct {
		path string
		want int
	}{
		{"/api/health", http.StatusOK},
		{"/_/", http.StatusNotFound},
		{"/api/does-not-exist", http.StatusNotFound},
	} {
		w := doJSON(t, mux, http.MethodGet, tc.path, nil)
		if w.Code != tc.want {
			t.Fatalf("GET %s: status %d, want %d (body: %s)", tc.path, w.Code, tc.want, w.Body.String())
		}
		if got := w.Header().Get("X-Robots-Tag"); got != "noindex, nofollow" {
			t.Fatalf("GET %s: X-Robots-Tag=%q, want noindex, nofollow", tc.path, got)
		}
		if tc.path == "/api/does-not-exist" && !strings.Contains(w.Header().Get("Content-Type"), "application/json") {
			t.Fatalf("GET %s: expected JSON 404, got Content-Type=%q body=%s", tc.path, w.Header().Get("Content-Type"), w.Body.String())
		}
	}

	// 3. GET /api/survey/editions & schema/2026.
	w := doJSON(t, mux, http.MethodGet, "/api/survey/editions", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("GET /api/survey/editions: %d %s", w.Code, w.Body.String())
	}
	if !strings.Contains(w.Body.String(), `"2026"`) {
		t.Fatalf("expected 2026 in editions response: %s", w.Body.String())
	}

	w = doJSON(t, mux, http.MethodGet, "/api/survey/schema/2026", nil)
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"closing"`) {
		t.Fatalf("GET /api/survey/schema/2026: %d %s", w.Code, w.Body.String())
	}

	// 4. Honeypot checked BEFORE edition lookup.
	w = doJSON(t, mux, http.MethodPost, "/api/survey/submit", map[string]any{
		"edition": "1999",
		"answers": map[string]any{},
		"hp":      "https://spam.example",
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("honeypot with unknown edition: got %d, want 400", w.Code)
	}

	ed, _, err := survey.NewDirStore(filepath.Join("..", "schema")).LoadEdition("2026")
	if err != nil {
		t.Fatalf("LoadEdition(2026): %v", err)
	}
	var heardAboutKey string
	for _, q := range ed.AllQuestions() {
		if q.Key == "heard_about" {
			heardAboutKey = q.Options[0].Key
			break
		}
	}

	// 5. Validation error JSON shape matches PocketBase contract.
	w = doJSON(t, mux, http.MethodPost, "/api/survey/submit", map[string]any{
		"edition": "2026",
		"answers": map[string]any{
			"consent":     true,
			"heard_about": heardAboutKey,
			"languages":   []string{"bogus"},
		},
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("invalid submit: got %d, want 400", w.Code)
	}
	var errResp struct {
		Data map[string]struct {
			Code string `json:"code"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &errResp); err != nil {
		t.Fatalf("unmarshal error response: %v", err)
	}
	if got := errResp.Data["languages"].Code; got != "validation_unknown_option" {
		t.Fatalf("got languages error code %q, want validation_unknown_option (body: %s)", got, w.Body.String())
	}
	if count, _ := app.CountRecords("responses"); count != 0 {
		t.Fatalf("invalid submit wrote %d responses", count)
	}

	// 6. Valid submit writes response, answers, schema_snapshots, and unlinkable report_subscribers.
	w = doJSON(t, mux, http.MethodPost, "/api/survey/submit", map[string]any{
		"edition": "2026",
		"hp":      "",
		"answers": map[string]any{
			"consent":      true,
			"heard_about":  heardAboutKey,
			"report_email": "Nate@Example.COM",
		},
	})
	if w.Code != http.StatusOK {
		t.Fatalf("valid submit: %d %s", w.Code, w.Body.String())
	}
	var okResp struct {
		ID      string `json:"id"`
		Edition string `json:"edition"`
		Answers int    `json:"answers"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &okResp); err != nil {
		t.Fatalf("unmarshal ok response: %v", err)
	}
	if okResp.ID == "" || okResp.Edition != "2026" || okResp.Answers != 2 {
		t.Fatalf("unexpected submit response: %+v", okResp)
	}
	if count, _ := app.CountRecords("schema_snapshots"); count != 1 {
		t.Fatalf("expected 1 schema_snapshots row, got %d", count)
	}
	subs, err := app.FindRecordsByFilter("report_subscribers", "email = {:email}", "", 10, 0, dbx.Params{"email": "nate@example.com"})
	if err != nil || len(subs) != 1 {
		t.Fatalf("expected 1 subscriber for nate@example.com, got %d (err=%v)", len(subs), err)
	}
	if count, _ := app.CountRecords("answers", dbx.HashExp{"question_key": "report_email"}); count != 0 {
		t.Fatalf("report_email must never be stored in answers")
	}

	// Repeat subscriber email succeeds without creating a duplicate.
	w = doJSON(t, mux, http.MethodPost, "/api/survey/submit", map[string]any{
		"edition": "2026",
		"answers": map[string]any{
			"consent":      true,
			"heard_about":  heardAboutKey,
			"report_email": "nate@example.com",
		},
	})
	if w.Code != http.StatusOK {
		t.Fatalf("repeat email submit: %d %s", w.Code, w.Body.String())
	}
	if count, _ := app.CountRecords("report_subscribers"); count != 1 {
		t.Fatalf("expected duplicate email to remain 1 subscriber, got %d", count)
	}
}

func TestPBSSRMountPrivatePathsAndCachePolicy(t *testing.T) {
	_, mux, ssrRenders := newConfiguredTestServer(t, false)

	// SSR renders root and /survey, plus in-process fetch to allowed API route.
	rootRes := doJSON(t, mux, http.MethodGet, "/", nil)
	if rootRes.Code != http.StatusOK || !strings.Contains(rootRes.Body.String(), "ssr:/") {
		t.Fatalf("GET /: %d %s", rootRes.Code, rootRes.Body.String())
	}
	if got := ssrRenders.Load(); got != 1 {
		t.Fatalf("after first GET /, got %d SSR renders, want 1", got)
	}

	// Second GET / must hit the in-memory PBSSR response cache (no extra render).
	rootRes2 := doJSON(t, mux, http.MethodGet, "/", nil)
	if rootRes2.Code != http.StatusOK || !strings.Contains(rootRes2.Body.String(), "ssr:/") {
		t.Fatalf("second GET /: %d %s", rootRes2.Code, rootRes2.Body.String())
	}
	if got := ssrRenders.Load(); got != 1 {
		t.Fatalf("expected second GET / to hit cache (still 1 render), got %d", got)
	}

	// /survey is NOT in AllowCacheRoutes("/"), so every request renders fresh.
	surveyRes := doJSON(t, mux, http.MethodGet, "/survey", nil)
	if surveyRes.Code != http.StatusOK || !strings.Contains(surveyRes.Body.String(), "ssr:/survey") {
		t.Fatalf("GET /survey: %d %s", surveyRes.Code, surveyRes.Body.String())
	}
	surveyRes2 := doJSON(t, mux, http.MethodGet, "/survey", nil)
	if surveyRes2.Code != http.StatusOK || !strings.Contains(surveyRes2.Body.String(), "ssr:/survey") {
		t.Fatalf("second GET /survey: %d %s", surveyRes2.Code, surveyRes2.Body.String())
	}
	if got := ssrRenders.Load(); got != 3 {
		t.Fatalf("expected /survey to bypass cache (3 total renders), got %d", got)
	}

	apiCheck := doJSON(t, mux, http.MethodGet, "/api-check", nil)
	if apiCheck.Code != http.StatusOK || !strings.Contains(apiCheck.Body.String(), "editions=1") {
		t.Fatalf("GET /api-check: %d %s", apiCheck.Code, apiCheck.Body.String())
	}

	// Private server bundle paths return 404.
	for _, p := range []string{"/server/ssr/entry-server.cjs", "/SERVER/ssr/entry-server.cjs", "/server/ssr/pbssr-manifest.json"} {
		w := doJSON(t, mux, http.MethodGet, p, nil)
		if w.Code != http.StatusNotFound {
			t.Fatalf("GET %s: got %d, want 404", p, w.Code)
		}
	}
}

func TestProductionDistSSREndToEnd(t *testing.T) {
	distFS, err := sodw.ProductionDist()
	if err != nil {
		t.Skipf("production dist not built: %v", err)
	}
	t.Setenv("APP_ORIGIN", "")

	// Copy backend/schema/2026.json to a temp dir forced to "open" so the test
	// does not depend on the repo schema's current status.
	schemaDir := t.TempDir()
	rawSchema, err := os.ReadFile(filepath.Join("..", "schema", "2026.json"))
	if err != nil {
		t.Fatalf("read 2026.json: %v", err)
	}
	var doc map[string]any
	if err := json.Unmarshal(rawSchema, &doc); err != nil {
		t.Fatalf("unmarshal 2026.json: %v", err)
	}
	doc["status"] = "open"
	openSchema, err := json.Marshal(doc)
	if err != nil {
		t.Fatalf("marshal 2026.json: %v", err)
	}
	if err := os.WriteFile(filepath.Join(schemaDir, "2026.json"), openSchema, 0o600); err != nil {
		t.Fatalf("write temp 2026.json: %v", err)
	}

	app := pocketbase.NewWithConfig(pocketbase.Config{
		DefaultDataDir:  t.TempDir(),
		DefaultDev:      false,
		HideStartBanner: true,
	})
	t.Cleanup(func() {
		event := new(core.TerminateEvent)
		event.App = app
		_ = app.OnTerminate().Trigger(event, func(e *core.TerminateEvent) error {
			return e.App.ClearBootstrap()
		})
	})

	if err := Configure(app, Config{
		PublicFS:        distFS,
		SchemaDir:       schemaDir,
		MigrationsDir:   filepath.Join("..", "pb_migrations"),
		FallbackToShell: false,
		Dev:             false,
	}); err != nil {
		t.Fatalf("Configure: %v", err)
	}

	var ssrEditionsFetches, ssrSchemaFetches atomic.Int64
	app.OnServe().BindFunc(func(se *core.ServeEvent) error {
		se.Router.BindFunc(func(e *core.RequestEvent) error {
			if pbssr.IsSubrequest(e.Request) {
				switch e.Request.URL.Path {
				case "/api/survey/editions":
					ssrEditionsFetches.Add(1)
				case "/api/survey/schema/2026":
					ssrSchemaFetches.Add(1)
				}
			}
			return e.Next()
		})
		return se.Next()
	})

	if err := app.Bootstrap(); err != nil {
		t.Fatalf("Bootstrap: %v", err)
	}
	if err := app.RunAllMigrations(); err != nil {
		t.Fatalf("RunAllMigrations: %v", err)
	}

	baseRouter, err := apis.NewRouter(app)
	if err != nil {
		t.Fatalf("apis.NewRouter: %v", err)
	}

	serveEvent := new(core.ServeEvent)
	serveEvent.App = app
	serveEvent.Router = baseRouter

	var mux http.Handler
	if err := app.OnServe().Trigger(serveEvent, func(e *core.ServeEvent) error {
		built, buildErr := e.Router.BuildMux()
		if buildErr != nil {
			return buildErr
		}
		mux = built
		return nil
	}); err != nil {
		t.Fatalf("OnServe: %v", err)
	}

	// GET / returns 200 HTML with real SSR content, public Cache-Control, and caches across repeated requests.
	root1 := doJSON(t, mux, http.MethodGet, "/", nil)
	if root1.Code != http.StatusOK || !strings.Contains(root1.Body.String(), "What it asks about") {
		t.Fatalf("GET /: status=%d body_len=%d", root1.Code, root1.Body.Len())
	}
	if got := root1.Header().Get("Cache-Control"); got != "public, max-age=60" {
		t.Fatalf("GET /: Cache-Control=%q, want public, max-age=60", got)
	}
	if got := ssrEditionsFetches.Load(); got != 1 {
		t.Fatalf("after first GET /, got %d SSR editions fetches, want 1", got)
	}

	root2 := doJSON(t, mux, http.MethodGet, "/", nil)
	if root2.Code != http.StatusOK || !strings.Contains(root2.Body.String(), "What it asks about") {
		t.Fatalf("second GET /: status=%d body_len=%d", root2.Code, root2.Body.Len())
	}
	if got := ssrEditionsFetches.Load(); got != 1 {
		t.Fatalf("expected second GET / to hit cache (still 1 fetch), got %d", got)
	}

	// GET /editions, /2026, /2026/data emit public Cache-Control.
	for _, p := range []string{"/editions", "/2026", "/2026/data"} {
		res := doJSON(t, mux, http.MethodGet, p, nil)
		if res.Code != http.StatusOK {
			t.Fatalf("GET %s: status=%d", p, res.Code)
		}
		if got := res.Header().Get("Cache-Control"); got != "public, max-age=60" {
			t.Fatalf("GET %s: Cache-Control=%q, want public, max-age=60", p, got)
		}
	}

	// Dynamic /sitemap.xml is served by Go results routes, not shadowed by static files.
	sm := doJSON(t, mux, http.MethodGet, "/sitemap.xml", nil)
	if sm.Code != http.StatusOK || !strings.Contains(sm.Header().Get("Content-Type"), "application/xml") {
		t.Fatalf("GET /sitemap.xml: status=%d ct=%q", sm.Code, sm.Header().Get("Content-Type"))
	}
	if !strings.Contains(sm.Body.String(), "/editions</loc>") {
		t.Fatalf("GET /sitemap.xml did not include dynamic /editions entry: %s", sm.Body.String())
	}

	// GET /survey returns 200 HTML with real SSR content, stays uncached and non-public.
	beforeSurvey := ssrSchemaFetches.Load()
	survey1 := doJSON(t, mux, http.MethodGet, "/survey", nil)
	if survey1.Code != http.StatusOK || !strings.Contains(survey1.Body.String(), "Privacy and consent") {
		t.Fatalf("GET /survey: status=%d body_len=%d", survey1.Code, survey1.Body.Len())
	}
	if cc := survey1.Header().Get("Cache-Control"); strings.Contains(cc, "public") {
		t.Fatalf("GET /survey must not return public Cache-Control, got %q", cc)
	}
	survey2 := doJSON(t, mux, http.MethodGet, "/survey", nil)
	if survey2.Code != http.StatusOK || !strings.Contains(survey2.Body.String(), "Privacy and consent") {
		t.Fatalf("second GET /survey: status=%d body_len=%d", survey2.Code, survey2.Body.Len())
	}
	if got := ssrSchemaFetches.Load() - beforeSurvey; got != 2 {
		t.Fatalf("expected /survey to bypass cache (2 fetches), got %d", got)
	}

	// Unknown route returns 404 HTML with not-found page and no public Cache-Control.
	notFound := doJSON(t, mux, http.MethodGet, "/definitely-not-a-page", nil)
	if notFound.Code != http.StatusNotFound || !strings.Contains(notFound.Body.String(), "There is nothing at this address") {
		t.Fatalf("GET /definitely-not-a-page: status=%d body=%s", notFound.Code, notFound.Body.String())
	}
	if cc := notFound.Header().Get("Cache-Control"); strings.Contains(cc, "public") {
		t.Fatalf("404 must not return public Cache-Control, got %q", cc)
	}

	// Private server manifest is never served.
	manifest := doJSON(t, mux, http.MethodGet, "/server/ssr/pbssr-manifest.json", nil)
	if manifest.Code != http.StatusNotFound {
		t.Fatalf("GET /server/ssr/pbssr-manifest.json: got %d, want 404", manifest.Code)
	}
}

func TestResolveOriginPrecedence(t *testing.T) {
	newAppWithURL := func(url string) *pocketbase.PocketBase {
		app := pocketbase.NewWithConfig(pocketbase.Config{
			DefaultDataDir:  t.TempDir(),
			HideStartBanner: true,
		})
		t.Cleanup(func() {
			event := new(core.TerminateEvent)
			event.App = app
			_ = app.OnTerminate().Trigger(event, func(e *core.TerminateEvent) error {
				return e.App.ClearBootstrap()
			})
		})
		if err := app.Bootstrap(); err != nil {
			t.Fatalf("Bootstrap: %v", err)
		}
		if url != "" {
			app.Settings().Meta.AppURL = url
		}
		return app
	}

	t.Run("fresh default localhost falls back to DefaultOrigin in production", func(t *testing.T) {
		t.Setenv("APP_ORIGIN", "")
		app := newAppWithURL("http://localhost:8090")
		if got := resolveOrigin(resolveExplicitOrigin(""), app, false); got != DefaultOrigin {
			t.Fatalf("got %q, want %q", got, DefaultOrigin)
		}
		if got := resolveOrigin(resolveExplicitOrigin(""), app, true); got != "http://localhost:8090" {
			t.Fatalf("dev mode: got %q, want http://localhost:8090", got)
		}
	})

	t.Run("trailing slash on default localhost also falls back in production", func(t *testing.T) {
		t.Setenv("APP_ORIGIN", "")
		app := newAppWithURL("http://localhost:8090/")
		if got := resolveOrigin(resolveExplicitOrigin(""), app, false); got != DefaultOrigin {
			t.Fatalf("got %q, want %q", got, DefaultOrigin)
		}
	})

	t.Run("custom Meta.AppURL beats DefaultOrigin", func(t *testing.T) {
		t.Setenv("APP_ORIGIN", "")
		app := newAppWithURL("https://survey.example.org")
		if got := resolveOrigin(resolveExplicitOrigin(""), app, false); got != "https://survey.example.org" {
			t.Fatalf("got %q, want https://survey.example.org", got)
		}
	})

	t.Run("APP_ORIGIN beats Meta.AppURL", func(t *testing.T) {
		t.Setenv("APP_ORIGIN", "https://env.example.org")
		app := newAppWithURL("https://survey.example.org")
		if got := resolveOrigin(resolveExplicitOrigin(""), app, false); got != "https://env.example.org" {
			t.Fatalf("got %q, want https://env.example.org", got)
		}
	})

	t.Run("explicit cfg.Origin beats APP_ORIGIN even when localhost", func(t *testing.T) {
		t.Setenv("APP_ORIGIN", "https://env.example.org")
		app := newAppWithURL("https://survey.example.org")
		if got := resolveOrigin(resolveExplicitOrigin("http://localhost:8090"), app, false); got != "http://localhost:8090" {
			t.Fatalf("got %q, want http://localhost:8090", got)
		}
	})
}

func TestSubmitRouteEdgeCases(t *testing.T) {
	app, mux, _ := newConfiguredTestServer(t, false)

	// Malformed JSON body returns 400.
	req := httptest.NewRequest(http.MethodPost, "/api/survey/submit", strings.NewReader("{bad json"))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("malformed JSON: got %d, want 400 (body: %s)", w.Code, w.Body.String())
	}

	// Non-object answers rejected with 400.
	for _, bad := range []any{nil, []any{"a"}, "not-an-object"} {
		w := doJSON(t, mux, http.MethodPost, "/api/survey/submit", map[string]any{
			"edition": "2026",
			"answers": bad,
		})
		if w.Code != http.StatusBadRequest {
			t.Fatalf("answers=%#v: got %d, want 400 (body: %s)", bad, w.Code, w.Body.String())
		}
	}

	// Non-zero/truthy hp rejected with 400 before edition lookup.
	for _, hp := range []any{1, true, "spam", []any{"x"}} {
		w := doJSON(t, mux, http.MethodPost, "/api/survey/submit", map[string]any{
			"edition": "1999",
			"answers": map[string]any{},
			"hp":      hp,
		})
		if w.Code != http.StatusBadRequest {
			t.Fatalf("hp=%#v: got %d, want 400 (body: %s)", hp, w.Code, w.Body.String())
		}
	}

	ed, _, err := survey.NewDirStore(filepath.Join("..", "schema")).LoadEdition("2026")
	if err != nil {
		t.Fatalf("LoadEdition(2026): %v", err)
	}
	var heardAboutKey string
	for _, q := range ed.AllQuestions() {
		if q.Key == "heard_about" {
			heardAboutKey = q.Options[0].Key
			break
		}
	}

	// Falsy numeric/bool hp passes, and multibyte source is truncated by runes (<=32).
	source := strings.Repeat("ñ", 40)
	w = doJSON(t, mux, http.MethodPost, "/api/survey/submit", map[string]any{
		"edition": "2026",
		"hp":      0,
		"source":  source,
		"answers": map[string]any{
			"consent":     true,
			"heard_about": heardAboutKey,
		},
	})
	if w.Code != http.StatusOK {
		t.Fatalf("hp=0 with multibyte source: got %d, want 200 (body: %s)", w.Code, w.Body.String())
	}
	var resp struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	rec, err := app.FindRecordById("responses", resp.ID)
	if err != nil {
		t.Fatalf("FindRecordById: %v", err)
	}
	if got, want := rec.GetString("source"), strings.Repeat("ñ", 32); got != want {
		t.Fatalf("truncated source mismatch: got %d runes (%q), want 32", len([]rune(got)), got)
	}
}

func TestNotifyEndpointAndRateLimitMigration(t *testing.T) {
	app, mux, _ := newConfiguredTestServer(t, false)

	// 1. Rate-limit rule for POST /api/survey/notify sits before /api/ and preserves existing rules.
	rules := app.Settings().RateLimits.Rules
	notifyIdx, submitIdx, apiIdx := -1, -1, -1
	for i, r := range rules {
		switch r.Label {
		case "POST /api/survey/notify":
			notifyIdx = i
			if r.MaxRequests != 15 || r.Duration != 3600 {
				t.Fatalf("unexpected notify rule limits: %+v", r)
			}
		case "POST /api/survey/submit":
			submitIdx = i
		case "/api/":
			apiIdx = i
		}
	}
	if notifyIdx == -1 || submitIdx == -1 || apiIdx == -1 {
		t.Fatalf("missing expected rate limit rules: %+v", rules)
	}
	if notifyIdx >= apiIdx {
		t.Fatalf("expected notify rule (%d) before /api/ (%d)", notifyIdx, apiIdx)
	}

	// 2. Honeypot checked first.
	w := doJSON(t, mux, http.MethodPost, "/api/survey/notify", map[string]any{
		"email":   "not-checked",
		"edition": "bad",
		"hp":      "bot",
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("honeypot notify: got %d, want 400", w.Code)
	}

	// 3. Invalid email and edition return 400 with field-level errors.
	w = doJSON(t, mux, http.MethodPost, "/api/survey/notify", map[string]any{
		"email":   "not-an-email",
		"edition": "1999",
		"hp":      "",
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("invalid notify: got %d, want 400 (body: %s)", w.Code, w.Body.String())
	}
	var errResp struct {
		Data map[string]struct {
			Code string `json:"code"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &errResp); err != nil {
		t.Fatalf("unmarshal error: %v", err)
	}
	if errResp.Data["email"].Code != "validation_invalid_email" || errResp.Data["edition"].Code != "validation_invalid_edition" {
		t.Fatalf("unexpected validation errors: %s", w.Body.String())
	}

	// Too-long email (>254 chars) rejected.
	longEmail := strings.Repeat("a", 245) + "@example.com"
	w = doJSON(t, mux, http.MethodPost, "/api/survey/notify", map[string]any{
		"email":   longEmail,
		"edition": "2027",
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("overlong email: got %d, want 400", w.Code)
	}

	// 4. Valid signup is stored lowercase and idempotently.
	for i := 0; i < 2; i++ {
		w = doJSON(t, mux, http.MethodPost, "/api/survey/notify", map[string]any{
			"email":   "Dev@Example.ORG",
			"edition": "2027",
			"hp":      "",
		})
		if w.Code != http.StatusOK {
			t.Fatalf("valid notify #%d: got %d %s", i+1, w.Code, w.Body.String())
		}
		if !strings.Contains(w.Body.String(), `"ok":true`) || !strings.Contains(w.Body.String(), `"edition":"2027"`) {
			t.Fatalf("unexpected notify response: %s", w.Body.String())
		}
	}
	subs, err := app.FindRecordsByFilter("report_subscribers", "email = {:email} && edition = {:edition}", "", 10, 0, dbx.Params{
		"email":   "dev@example.org",
		"edition": "2027",
	})
	if err != nil || len(subs) != 1 {
		t.Fatalf("expected 1 idempotent subscriber, got %d (err=%v)", len(subs), err)
	}
}

func TestResultsRoutesAndCacheAllowlist(t *testing.T) {
	_, mux, ssrRenders := newConfiguredTestServerCustom(t, false, syntheticDistFS(), syntheticReportsFS(), []string{"2026"})

	// Published results API routes are mounted with X-Robots-Tag.
	w := doJSON(t, mux, http.MethodGet, "/api/results/editions", nil)
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"2026"`) {
		t.Fatalf("GET /api/results/editions: %d %s", w.Code, w.Body.String())
	}
	if got := w.Header().Get("X-Robots-Tag"); got != "noindex, nofollow" {
		t.Fatalf("expected noindex on /api/results/editions, got %q", got)
	}

	w = doJSON(t, mux, http.MethodGet, "/api/results/2026", nil)
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"latestVersion":"v1"`) {
		t.Fatalf("GET /api/results/2026: %d %s", w.Code, w.Body.String())
	}

	// Static companion routes work without noindex.
	for _, tc := range []struct {
		path string
		want string
	}{
		{"/data/2026/latest/aggregates.csv", "text/csv; charset=utf-8"},
		{"/2026/report.md", "text/markdown; charset=utf-8"},
		{"/llms.txt", "text/plain; charset=utf-8"},
		{"/sitemap.xml", "application/xml; charset=utf-8"},
	} {
		w := doJSON(t, mux, http.MethodGet, tc.path, nil)
		if w.Code != http.StatusOK || w.Header().Get("Content-Type") != tc.want {
			t.Fatalf("GET %s: status=%d ct=%q body=%s", tc.path, w.Code, w.Header().Get("Content-Type"), w.Body.String())
		}
		if got := w.Header().Get("X-Robots-Tag"); got != "" {
			t.Fatalf("GET %s: unexpected X-Robots-Tag=%q", tc.path, got)
		}
	}

	// /editions, /2026, and /2026/data are cached across repeated requests; /survey is not.
	for _, p := range []string{"/editions", "/2026", "/2026/data"} {
		before := ssrRenders.Load()
		r1 := doJSON(t, mux, http.MethodGet, p, nil)
		r2 := doJSON(t, mux, http.MethodGet, p, nil)
		if r1.Code != http.StatusOK || r2.Code != http.StatusOK {
			t.Fatalf("GET %s: statuses %d, %d", p, r1.Code, r2.Code)
		}
		if got := ssrRenders.Load() - before; got != 1 {
			t.Fatalf("expected %s to render once and hit cache, got %d renders", p, got)
		}
	}

	before := ssrRenders.Load()
	_ = doJSON(t, mux, http.MethodGet, "/survey", nil)
	_ = doJSON(t, mux, http.MethodGet, "/survey", nil)
	if got := ssrRenders.Load() - before; got != 2 {
		t.Fatalf("expected /survey to bypass cache (2 renders), got %d", got)
	}
}

func TestLiveEditionsVsFrozenSnapshotRouting(t *testing.T) {
	t.Run("live edition in client/frontend-manifest.json falls through to PBSSR", func(t *testing.T) {
		dist := syntheticDistFS()
		dist["client/frontend-manifest.json"] = &fstest.MapFile{Data: []byte(`{"liveEditions":["2026"]}`)}
		_, mux, _ := newConfiguredTestServerCustom(t, false, dist, syntheticReportsFS(), nil)

		w := doJSON(t, mux, http.MethodGet, "/2026", nil)
		if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), "ssr:/2026") {
			t.Fatalf("GET /2026: status=%d body=%s", w.Code, w.Body.String())
		}
	})

	t.Run("live edition in frontend-manifest.json falls through to PBSSR", func(t *testing.T) {
		dist := syntheticDistFS()
		dist["frontend-manifest.json"] = &fstest.MapFile{Data: []byte(`{"liveEditions":["2026"]}`)}
		_, mux, _ := newConfiguredTestServerCustom(t, false, dist, syntheticReportsFS(), nil)

		for _, tc := range []struct {
			path string
			want string
		}{
			{"/2026", "ssr:/2026"},
			{"/2026/data", "ssr:/2026/data"},
		} {
			w := doJSON(t, mux, http.MethodGet, tc.path, nil)
			if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), tc.want) {
				t.Fatalf("GET %s: status=%d body=%s (want %q)", tc.path, w.Code, w.Body.String(), tc.want)
			}
		}
	})

	t.Run("non-live edition serves frozen pages and assets from reports/site", func(t *testing.T) {
		dist := syntheticDistFS()
		dist["frontend-manifest.json"] = &fstest.MapFile{Data: []byte(`{"liveEditions":["2027"]}`)}
		_, mux, ssrRenders := newConfiguredTestServerCustom(t, false, dist, syntheticReportsFS(), nil)

		for _, tc := range []struct {
			path string
			want string
		}{
			{"/2026", "frozen:2026"},
			{"/2026/", "frozen:2026"},
			{"/2026/data", "frozen:2026/data"},
			{"/2026/data/", "frozen:2026/data"},
		} {
			w := doJSON(t, mux, http.MethodGet, tc.path, nil)
			if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), tc.want) {
				t.Fatalf("GET %s: status=%d body=%s (want %q)", tc.path, w.Code, w.Body.String(), tc.want)
			}
			if got := w.Header().Get("Content-Type"); got != "text/html; charset=utf-8" {
				t.Fatalf("GET %s: Content-Type=%q", tc.path, got)
			}
			if got := w.Header().Get("Cache-Control"); got != "public, max-age=300" {
				t.Fatalf("GET %s: Cache-Control=%q", tc.path, got)
			}
			if got := w.Header().Get("X-Content-Type-Options"); got != "nosniff" {
				t.Fatalf("GET %s: X-Content-Type-Options=%q", tc.path, got)
			}
		}
		if got := ssrRenders.Load(); got != 0 {
			t.Fatalf("frozen pages must not hit PBSSR, got %d renders", got)
		}

		assetRes := doJSON(t, mux, http.MethodGet, "/2026/_assets/app.js", nil)
		if assetRes.Code != http.StatusOK || !strings.Contains(assetRes.Body.String(), "frozen-2026") {
			t.Fatalf("GET /2026/_assets/app.js: status=%d body=%s", assetRes.Code, assetRes.Body.String())
		}
		if got := assetRes.Header().Get("Cache-Control"); got != "public, max-age=31536000, immutable" {
			t.Fatalf("asset Cache-Control=%q", got)
		}
		if got := assetRes.Header().Get("Content-Type"); got != "text/javascript; charset=utf-8" {
			t.Fatalf("asset Content-Type=%q", got)
		}

		// Missing frozen asset returns 404 without falling through to PBSSR.
		missing := doJSON(t, mux, http.MethodGet, "/2026/_assets/does-not-exist.js", nil)
		if missing.Code != http.StatusNotFound || strings.Contains(missing.Body.String(), "ssr:") {
			t.Fatalf("missing frozen asset: status=%d body=%s", missing.Code, missing.Body.String())
		}

		// Path traversal attempts under _assets return 404.
		for _, bad := range []string{
			"/2026/_assets/..%2Fdata%2Fv1%2Fmanifest.json",
			"/2026/_assets/..%2Findex.html",
			"/2026/_assets/",
		} {
			w := doJSON(t, mux, http.MethodGet, bad, nil)
			if w.Code != http.StatusNotFound {
				t.Fatalf("GET %s: got %d, want 404 (body=%s)", bad, w.Code, w.Body.String())
			}
		}

		// Edition without frozen site still falls through to PBSSR.
		liveFallback := doJSON(t, mux, http.MethodGet, "/2027", nil)
		if liveFallback.Code != http.StatusOK || !strings.Contains(liveFallback.Body.String(), "ssr:/2027") {
			t.Fatalf("GET /2027: status=%d body=%s", liveFallback.Code, liveFallback.Body.String())
		}
	})

	t.Run("missing or invalid frontend-manifest.json falls back to frozen snapshots", func(t *testing.T) {
		dist := syntheticDistFS()
		dist["frontend-manifest.json"] = &fstest.MapFile{Data: []byte(`{invalid json`)}
		_, mux, _ := newConfiguredTestServerCustom(t, false, dist, syntheticReportsFS(), nil)

		w := doJSON(t, mux, http.MethodGet, "/2026", nil)
		if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), "frozen:2026") {
			t.Fatalf("GET /2026 with invalid manifest: status=%d body=%s", w.Code, w.Body.String())
		}
	})

	t.Run("Config.LiveEditions overrides frontend-manifest.json", func(t *testing.T) {
		dist := syntheticDistFS()
		dist["frontend-manifest.json"] = &fstest.MapFile{Data: []byte(`{"liveEditions":["2026"]}`)}
		_, mux, _ := newConfiguredTestServerCustom(t, false, dist, syntheticReportsFS(), []string{})

		w := doJSON(t, mux, http.MethodGet, "/2026", nil)
		if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), "frozen:2026") {
			t.Fatalf("GET /2026 with empty LiveEditions override: status=%d body=%s", w.Code, w.Body.String())
		}
	})
}
