package main

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"strings"

	"github.com/nedpals/pbssr"
	"github.com/nedpals/pbssr/fetch"
	"github.com/nedpals/pbssr/prerender"
	"github.com/spf13/cobra"

	"github.com/webdavao/state-of-davao-web/backend/results"
	"github.com/webdavao/state-of-davao-web/backend/server"
	"github.com/webdavao/state-of-davao-web/backend/survey"
)

type prerenderConfig struct {
	OutDir      string
	Origin      string
	SchemaDir   string
	EditionsDir string
	PublicDir   string
	PublicFS    fs.FS
	EditionsFS  fs.FS
}

func newPrerenderCmd() *cobra.Command {
	var cfg prerenderConfig

	cmd := &cobra.Command{
		Use:   "prerender",
		Short: "Export a standalone static archive of results pages and open data files",
		RunE: func(cmd *cobra.Command, _ []string) error {
			if strings.TrimSpace(cfg.OutDir) == "" {
				return errors.New("--out is required")
			}
			return runPrerender(cmd.Context(), cfg)
		},
	}

	flags := cmd.Flags()
	flags.StringVar(&cfg.OutDir, "out", "", "destination directory for the exported static archive (required)")
	flags.StringVar(&cfg.Origin, "origin", server.DefaultOrigin, "canonical public origin for prerendered pages, llms.txt, and sitemap.xml")
	flags.StringVar(&cfg.SchemaDir, "schema-dir", "backend/schema", "directory containing survey edition JSON schemas")
	flags.StringVar(&cfg.EditionsDir, "editions-dir", "editions", "directory containing published immutable edition releases")
	flags.StringVar(&cfg.PublicDir, "public-dir", "frontend/dist", "directory containing built frontend assets")
	_ = cmd.MarkFlagRequired("out")

	return cmd
}

func runPrerender(ctx context.Context, cfg prerenderConfig) error {
	if ctx == nil {
		ctx = context.Background()
	}

	origin := strings.TrimSpace(cfg.Origin)
	if origin == "" {
		origin = server.DefaultOrigin
	}

	surveyStore := survey.NewDirStore(cfg.SchemaDir)
	var resultsStore *results.Store
	if cfg.EditionsFS != nil {
		resultsStore = results.NewFSStore(cfg.EditionsFS)
	} else {
		resultsStore = results.NewDirStore(cfg.EditionsDir)
	}

	editions, err := resultsStore.ListEditions()
	if err != nil {
		return fmt.Errorf("list published editions: %w", err)
	}

	routes := []string{"/", "/editions/"}
	for _, ed := range editions {
		routes = append(routes, "/"+ed.Edition+"/", "/"+ed.Edition+"/data/")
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

	apiHandler := newPrerenderAPIHandler(surveyStore, resultsStore, origin)
	siteCfg := pbssr.SiteConfig{
		PublicFS:  cfg.PublicFS,
		PublicDir: cfg.PublicDir,
		Origin:    origin,
		Cache:     nil,
		Stream:    false,
		Handler:   apiHandler,
		Renderer: pbssr.Config{
			Execution: pbssr.Fresh(),
			Fetch: fetch.Config{
				Handler:    apiHandler,
				AllowFetch: allowFetch,
			},
		},
	}
	if siteCfg.PublicFS != nil {
		siteCfg.PublicDir = ""
	}

	site, err := pbssr.NewSite(siteCfg)
	if err != nil {
		return fmt.Errorf("create pbssr site: %w", err)
	}
	defer func() {
		_ = site.Shutdown(context.Background())
	}()

	if err := prerender.Export(ctx, site, prerender.Options{
		BaseURL:     origin,
		Routes:      routes,
		Destination: cfg.OutDir,
	}); err != nil {
		return fmt.Errorf("prerender export: %w", err)
	}

	if err := results.WriteStaticArchive(cfg.OutDir, resultsStore, origin); err != nil {
		return fmt.Errorf("write companion static archive: %w", err)
	}

	return nil
}

func newPrerenderAPIHandler(surveyStore *survey.Store, resultsStore *results.Store, origin string) http.Handler {
	mux := http.NewServeMux()
	surveyHandler := survey.NewReadOnlyHandler(surveyStore)
	resultsHandler := results.NewHandler(resultsStore, origin)
	mux.Handle("/api/survey/", surveyHandler)
	mux.Handle("/api/results/", resultsHandler)
	mux.Handle("/data/", resultsHandler)
	mux.Handle("/llms.txt", resultsHandler)
	mux.Handle("/sitemap.xml", resultsHandler)
	return mux
}
