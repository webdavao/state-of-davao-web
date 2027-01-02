// Package server configures a PocketBase app to host the State of Davao Web
// survey API, JS migrations, security headers, and PBSSR frontend site.
package server

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"path"
	"strings"
	"time"

	"github.com/nedpals/pbssr"
	"github.com/nedpals/pbssr/fetch"
	pbadapter "github.com/nedpals/pbssr/pocketbase"
	"github.com/pocketbase/pocketbase"
	"github.com/pocketbase/pocketbase/core"
	"github.com/pocketbase/pocketbase/plugins/jsvm"
	"github.com/pocketbase/pocketbase/tools/hook"

	"github.com/webdavao/state-of-davao-web/backend/results"
	"github.com/webdavao/state-of-davao-web/backend/survey"
)

// DefaultOrigin is used in production when Config.Origin, APP_ORIGIN, and
// PocketBase's Meta.AppURL are unset (or still at PocketBase's default localhost URL).
const DefaultOrigin = "https://state.webdavao.org"

const defaultPBAppURL = "http://localhost:8090"

// Config defines hosting options for Configure.
type Config struct {
	// PublicFS supplies an embedded frontend build (production). When non-nil,
	// PublicDir is ignored.
	PublicFS fs.FS
	// PublicDir supplies a disk frontend build directory (dev or explicit override).
	PublicDir string
	// ReportsFS supplies an embedded reports/ archive (production).
	// When non-nil, ReportsDir is ignored.
	ReportsFS fs.FS
	// ReportsDir supplies a disk reports/ archive directory (dev or explicit override).
	ReportsDir string
	// LiveEditions overrides frontend-manifest.json when non-nil (primarily for tests).
	LiveEditions []string
	// AllowMissingBuild allows starting before frontend/dist exists.
	AllowMissingBuild bool
	// SchemaDir holds edition JSON files (loaded on each request).
	SchemaDir string
	// MigrationsDir holds the PocketBase JS migration files.
	MigrationsDir string
	// Origin overrides APP_ORIGIN, Meta.AppURL, and DefaultOrigin.
	Origin string
	// FallbackToShell allows the 200 HTML shell fallback on GET/HEAD render errors.
	FallbackToShell bool
	// Dev disables production response caching and selects dev behavior.
	Dev bool
}

// Configure wires migrations, survey API routes, X-Robots-Tag middleware, and
// the PBSSR site catch-all onto app.
func Configure(app *pocketbase.PocketBase, cfg Config) error {
	return configureApp(app, cfg)
}

func configureApp(app core.App, cfg Config) error {
	if err := jsvm.Register(app, jsvm.Config{
		MigrationsDir: cfg.MigrationsDir,
		HooksDir:      "",
		// Never load legacy JS hooks even if a stale pb_hooks dir sits next to pb_data.
		HooksFilesPattern: "a^",
	}); err != nil {
		return fmt.Errorf("register jsvm migrations: %w", err)
	}

	allowFetch, err := fetch.AllowRoutes(
		"GET /api/survey/editions",
		"GET /api/survey/schema/{edition}",
		"GET /api/results/editions",
		"GET /api/results/{edition}",
	)
	if err != nil {
		return fmt.Errorf("build fetch allowlist: %w", err)
	}

	var cacheCfg *pbssr.CacheConfig
	if !cfg.Dev {
		baseAllowCache, err := pbssr.AllowCacheRoutes(
			"/",
			"/editions",
			"/{edition}",
			"/{edition}/data",
		)
		if err != nil {
			return fmt.Errorf("build cache allowlist: %w", err)
		}
		allowCache := func(r *http.Request) bool {
			if !baseAllowCache(r) {
				return false
			}
			p := r.URL.Path
			if p == "/" || p == "/editions" {
				return true
			}
			trimmed := strings.TrimPrefix(p, "/")
			trimmed = strings.TrimSuffix(trimmed, "/data")
			return results.IsValidEditionCode(trimmed)
		}
		cacheCfg = &pbssr.CacheConfig{
			Allow:                allowCache,
			TTL:                  60 * time.Second,
			StaleWhileRevalidate: 5 * time.Minute,
		}
	}

	resultsStore := resolveResultsStore(cfg)
	liveEditions := loadLiveEditions(cfg)
	explicitOrigin := resolveExplicitOrigin(cfg.Origin)

	// Register middleware, API routes, and immutable results routes before RegisterSite's catch-all.
	app.OnServe().Bind(&hook.Handler[*core.ServeEvent]{
		Priority: -1,
		Func: func(se *core.ServeEvent) error {
			se.Router.BindFunc(func(e *core.RequestEvent) error {
				path := e.Request.URL.Path
				if path == "/_" || strings.HasPrefix(path, "/_/") || strings.HasPrefix(path, "/api/") {
					e.Response.Header().Set("X-Robots-Tag", "noindex, nofollow")
				}
				return e.Next()
			})
			resolvedOrigin := resolveOrigin(explicitOrigin, se.App, cfg.Dev)
			survey.RegisterRoutes(se, survey.NewDirStore(cfg.SchemaDir))
			results.RegisterRoutes(se, resultsStore, resolvedOrigin, liveEditions)
			return se.Next()
		},
	})

	baseSiteCfg := pbadapter.SiteConfig{
		PublicFS:          cfg.PublicFS,
		PublicDir:         cfg.PublicDir,
		AllowMissingBuild: cfg.AllowMissingBuild,
		FallbackToShell:   cfg.FallbackToShell,
		Cache:             cacheCfg,
		Renderer: pbssr.Config{
			Execution: pbssr.Fresh(),
			Fetch: fetch.Config{
				AllowFetch: allowFetch,
			},
		},
	}
	if baseSiteCfg.PublicFS != nil {
		baseSiteCfg.PublicDir = ""
	}

	if explicitOrigin != "" || app.IsBootstrapped() {
		baseSiteCfg.Origin = resolveOrigin(explicitOrigin, app, cfg.Dev)
		pbadapter.RegisterSite(app, baseSiteCfg)
		return nil
	}

	// Wait until PocketBase finishes loading settings from the DB so Meta.AppURL
	// is respected before falling back to DefaultOrigin.
	app.OnBootstrap().BindFunc(func(e *core.BootstrapEvent) error {
		if err := e.Next(); err != nil {
			return err
		}
		siteCfg := baseSiteCfg
		siteCfg.Origin = resolveOrigin("", e.App, cfg.Dev)
		pbadapter.RegisterSite(e.App, siteCfg)
		return nil
	})

	return nil
}

type frontendManifest struct {
	LiveEditions []string `json:"liveEditions"`
}

func resolveResultsStore(cfg Config) *results.Store {
	if cfg.ReportsFS != nil {
		return results.NewFSStore(cfg.ReportsFS)
	}
	if dir := strings.TrimSpace(cfg.ReportsDir); dir != "" {
		return results.NewDirStore(dir)
	}
	return results.NewFSStore(nil)
}

func loadLiveEditions(cfg Config) map[string]bool {
	out := make(map[string]bool)
	if cfg.LiveEditions != nil {
		for _, code := range cfg.LiveEditions {
			code = strings.TrimSpace(code)
			if results.IsValidEditionCode(code) {
				out[code] = true
			}
		}
		return out
	}

	var fsys fs.FS
	if cfg.PublicFS != nil {
		fsys = cfg.PublicFS
	} else if dir := strings.TrimSpace(cfg.PublicDir); dir != "" {
		fsys = os.DirFS(dir)
	}
	if fsys == nil {
		return out
	}

	candidates := []string{"frontend-manifest.json"}
	if buildManifest, err := pbssr.LoadBuildManifest(fsys); err == nil && buildManifest.ClientDir != "" {
		candidates = append(candidates, path.Join(buildManifest.ClientDir, "frontend-manifest.json"))
	} else {
		candidates = append(candidates, "client/frontend-manifest.json")
	}

	var data []byte
	var readErr error
	for _, rel := range candidates {
		data, readErr = fs.ReadFile(fsys, rel)
		if readErr == nil {
			break
		}
	}
	if readErr != nil {
		return out
	}
	var manifest frontendManifest
	if err := json.Unmarshal(data, &manifest); err != nil {
		return out
	}
	for _, code := range manifest.LiveEditions {
		code = strings.TrimSpace(code)
		if results.IsValidEditionCode(code) {
			out[code] = true
		}
	}
	return out
}

func resolveExplicitOrigin(cfgOrigin string) string {
	if s := strings.TrimSpace(cfgOrigin); s != "" {
		return s
	}
	return strings.TrimSpace(os.Getenv("APP_ORIGIN"))
}

func resolveOrigin(explicit string, app core.App, dev bool) string {
	if explicit != "" {
		return explicit
	}
	if app != nil && app.Settings() != nil {
		if s := strings.TrimSpace(app.Settings().Meta.AppURL); s != "" {
			if dev || strings.TrimRight(s, "/") != defaultPBAppURL {
				return s
			}
		}
	}
	return DefaultOrigin
}
