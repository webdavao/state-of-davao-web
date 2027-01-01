package main

import (
	"errors"
	"log"
	"os"

	"github.com/pocketbase/pocketbase"
	"github.com/spf13/pflag"

	sodw "github.com/webdavao/state-of-davao-web"
	"github.com/webdavao/state-of-davao-web/backend/server"
)

func main() {
	app := pocketbase.New()

	var (
		schemaDir       string
		editionsDir     string
		migrationsDir   string
		publicDir       string
		origin          string
		fallbackToShell bool
	)

	app.RootCmd.AddCommand(newPrerenderCmd())

	if len(os.Args) > 1 && os.Args[1] == "prerender" {
		if err := app.RootCmd.Execute(); err != nil {
			log.Fatal(err)
		}
		return
	}

	flags := app.RootCmd.PersistentFlags()
	flags.StringVar(&schemaDir, "schema-dir", "backend/schema", "directory containing survey edition JSON schemas")
	flags.StringVar(&editionsDir, "editions-dir", "editions", "directory containing published immutable edition releases")
	flags.StringVar(&migrationsDir, "migrations-dir", "backend/pb_migrations", "directory containing PocketBase JS migrations")
	flags.StringVar(&publicDir, "public-dir", "frontend/dist", "directory containing built frontend assets")
	flags.StringVar(&origin, "origin", os.Getenv("APP_ORIGIN"), "canonical public origin for SSR requests")
	flags.BoolVar(&fallbackToShell, "fallback-to-shell", !app.IsDev(), "fall back to the 200 HTML shell on SSR render errors")

	parseErr := app.RootCmd.ParseFlags(os.Args[1:])
	if parseErr != nil && !errors.Is(parseErr, pflag.ErrHelp) {
		log.Fatal(parseErr)
	}

	cfg := server.Config{
		SchemaDir:       schemaDir,
		MigrationsDir:   migrationsDir,
		Origin:          origin,
		FallbackToShell: fallbackToShell,
		Dev:             app.IsDev(),
	}

	if app.IsDev() || flags.Changed("public-dir") {
		cfg.PublicDir = publicDir
	} else if !errors.Is(parseErr, pflag.ErrHelp) {
		distFS, err := sodw.ProductionDist()
		if err != nil {
			log.Fatal(err)
		}
		cfg.PublicFS = distFS
	}

	if app.IsDev() || flags.Changed("editions-dir") {
		cfg.EditionsDir = editionsDir
	} else if !errors.Is(parseErr, pflag.ErrHelp) {
		editionsFS, err := sodw.ProductionEditions()
		if err != nil {
			log.Fatal(err)
		}
		cfg.EditionsFS = editionsFS
	}

	if err := server.Configure(app, cfg); err != nil {
		log.Fatal(err)
	}

	if err := app.Start(); err != nil {
		log.Fatal(err)
	}
}
