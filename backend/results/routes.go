package results

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/pocketbase/pocketbase/core"
)

// RegisterRoutes mounts the immutable published results API, raw data download
// routes, markdown report routes, frozen edition snapshot routes, /llms.txt,
// and /sitemap.xml on se.Router. Register these before PBSSR's catch-all route.
// Editions present in liveEditions fall through to PBSSR instead of serving a
// frozen snapshot.
func RegisterRoutes(se *core.ServeEvent, store *Store, origin string, liveEditions map[string]bool) {
	se.Router.GET("/api/results/editions", func(e *core.RequestEvent) error {
		editions, err := store.ListEditions()
		if err != nil {
			return e.InternalServerError("Failed to list published editions.", err)
		}
		return e.JSON(http.StatusOK, map[string]any{"editions": editions})
	})

	se.Router.GET("/api/results/{edition}", func(e *core.RequestEvent) error {
		edition := e.Request.PathValue("edition")
		version := e.Request.URL.Query().Get("version")
		payload, err := store.LoadEdition(edition, version)
		if err != nil {
			if errors.Is(err, ErrNotFound) {
				return e.NotFoundError("Unknown edition or version.", nil)
			}
			return e.InternalServerError("Failed to load edition results.", err)
		}
		return e.JSON(http.StatusOK, payload)
	})

	se.Router.GET("/data/{edition}/{version}/{file}", func(e *core.RequestEvent) error {
		resolved, err := store.ReadFile(
			e.Request.PathValue("edition"),
			e.Request.PathValue("version"),
			e.Request.PathValue("file"),
		)
		if err != nil {
			if errors.Is(err, ErrNotFound) {
				return e.NotFoundError("File not found.", nil)
			}
			return e.InternalServerError("Failed to read release file.", err)
		}
		setDataHeaders(e.Response.Header(), resolved)
		return e.Blob(http.StatusOK, resolved.ContentType, resolved.Data)
	})

	// Handle /{edition}/report.md, /{edition}/_assets/{rest...}, and frozen
	// edition pages in middleware instead of registering wildcard patterns that
	// conflict with PocketBase's admin UI route "GET /_/{path...}" in ServeMux.
	se.Router.BindFunc(func(e *core.RequestEvent) error {
		if e.Request.Method != http.MethodGet && e.Request.Method != http.MethodHead {
			return e.Next()
		}
		reqPath := e.Request.URL.Path

		if edition, ok := parseReportMarkdownPath(reqPath); ok {
			resolved, err := store.ReadLatestReport(edition)
			if err != nil {
				if errors.Is(err, ErrNotFound) {
					return e.NotFoundError("Report not found.", nil)
				}
				return e.InternalServerError("Failed to read report.", err)
			}
			h := e.Response.Header()
			h.Set("X-Content-Type-Options", "nosniff")
			h.Set("Cache-Control", "public, max-age=300")
			return e.Blob(http.StatusOK, resolved.ContentType, resolved.Data)
		}

		if edition, relPath, ok := parseFrozenAssetPath(reqPath); ok {
			data, contentType, err := store.ReadFrozenAsset(edition, relPath)
			if err != nil {
				if errors.Is(err, ErrNotFound) {
					return e.NotFoundError("Asset not found.", nil)
				}
				return e.InternalServerError("Failed to read frozen asset.", err)
			}
			h := e.Response.Header()
			h.Set("X-Content-Type-Options", "nosniff")
			h.Set("Cache-Control", "public, max-age=31536000, immutable")
			return e.Blob(http.StatusOK, contentType, data)
		}

		if edition, page, ok := parseEditionPagePath(reqPath); ok && !liveEditions[edition] {
			body, err := store.ReadFrozenPage(edition, page)
			if err == nil {
				h := e.Response.Header()
				h.Set("X-Content-Type-Options", "nosniff")
				h.Set("Cache-Control", "public, max-age=300")
				return e.Blob(http.StatusOK, "text/html; charset=utf-8", body)
			}
			if !errors.Is(err, ErrNotFound) {
				return e.InternalServerError("Failed to read frozen edition page.", err)
			}
		}

		return e.Next()
	})

	se.Router.GET("/llms.txt", func(e *core.RequestEvent) error {
		body, err := store.BuildLLMsTxt(origin)
		if err != nil {
			return e.InternalServerError("Failed to render llms.txt.", err)
		}
		e.Response.Header().Set("X-Content-Type-Options", "nosniff")
		return e.Blob(http.StatusOK, "text/plain; charset=utf-8", body)
	})

	se.Router.GET("/sitemap.xml", func(e *core.RequestEvent) error {
		body, err := store.BuildSitemapXML(origin)
		if err != nil {
			return e.InternalServerError("Failed to render sitemap.xml.", err)
		}
		e.Response.Header().Set("X-Content-Type-Options", "nosniff")
		return e.Blob(http.StatusOK, "application/xml; charset=utf-8", body)
	})
}

func parseReportMarkdownPath(p string) (string, bool) {
	if !strings.HasPrefix(p, "/") || !strings.HasSuffix(p, "/report.md") {
		return "", false
	}
	edition := strings.TrimSuffix(strings.TrimPrefix(p, "/"), "/report.md")
	if !IsValidEditionCode(edition) {
		return "", false
	}
	return edition, true
}

func parseFrozenAssetPath(p string) (edition, relPath string, ok bool) {
	if !strings.HasPrefix(p, "/") {
		return "", "", false
	}
	year, rest, found := strings.Cut(strings.TrimPrefix(p, "/"), "/_assets/")
	if !found || !IsValidEditionCode(year) {
		return "", "", false
	}
	return year, rest, true
}

func parseEditionPagePath(p string) (edition, page string, ok bool) {
	if !strings.HasPrefix(p, "/") {
		return "", "", false
	}
	trimmed := strings.TrimSuffix(strings.TrimPrefix(p, "/"), "/")
	if IsValidEditionCode(trimmed) {
		return trimmed, "", true
	}
	if strings.HasSuffix(trimmed, "/data") {
		year := strings.TrimSuffix(trimmed, "/data")
		if IsValidEditionCode(year) {
			return year, "data", true
		}
	}
	return "", "", false
}

func setDataHeaders(h http.Header, resolved *ResolvedFile) {
	h.Set("X-Content-Type-Options", "nosniff")
	if resolved.IsLatest {
		h.Set("Cache-Control", "public, max-age=300")
		h.Set("Content-Location", fmt.Sprintf("/data/%s/%s/%s", resolved.Edition, resolved.ResolvedVersion, resolved.Filename))
	} else {
		h.Set("Cache-Control", "public, max-age=31536000, immutable")
	}
}

// NewHandler returns a plain net/http handler serving the public results API
// and companion files without PocketBase. It is used by `sodw prerender` to
// satisfy in-process SSR fetch() calls.
func NewHandler(store *Store, origin string) http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/results/editions", func(w http.ResponseWriter, _ *http.Request) {
		editions, err := store.ListEditions()
		if err != nil {
			writeJSONError(w, http.StatusInternalServerError, "Failed to list published editions.")
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"editions": editions})
	})

	mux.HandleFunc("GET /api/results/{edition}", func(w http.ResponseWriter, r *http.Request) {
		payload, err := store.LoadEdition(r.PathValue("edition"), r.URL.Query().Get("version"))
		if err != nil {
			if errors.Is(err, ErrNotFound) {
				writeJSONError(w, http.StatusNotFound, "Unknown edition or version.")
				return
			}
			writeJSONError(w, http.StatusInternalServerError, "Failed to load edition results.")
			return
		}
		writeJSON(w, http.StatusOK, payload)
	})

	mux.HandleFunc("GET /data/{edition}/{version}/{file}", func(w http.ResponseWriter, r *http.Request) {
		resolved, err := store.ReadFile(r.PathValue("edition"), r.PathValue("version"), r.PathValue("file"))
		if err != nil {
			if errors.Is(err, ErrNotFound) {
				writeJSONError(w, http.StatusNotFound, "File not found.")
				return
			}
			writeJSONError(w, http.StatusInternalServerError, "Failed to read release file.")
			return
		}
		setDataHeaders(w.Header(), resolved)
		w.Header().Set("Content-Type", resolved.ContentType)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(resolved.Data)
	})

	mux.HandleFunc("GET /{edition}/report.md", func(w http.ResponseWriter, r *http.Request) {
		resolved, err := store.ReadLatestReport(r.PathValue("edition"))
		if err != nil {
			if errors.Is(err, ErrNotFound) {
				http.NotFound(w, r)
				return
			}
			http.Error(w, "Failed to read report.", http.StatusInternalServerError)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "public, max-age=300")
		w.Header().Set("Content-Type", resolved.ContentType)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(resolved.Data)
	})

	mux.HandleFunc("GET /llms.txt", func(w http.ResponseWriter, _ *http.Request) {
		body, err := store.BuildLLMsTxt(origin)
		if err != nil {
			http.Error(w, "Failed to render llms.txt.", http.StatusInternalServerError)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(body)
	})

	mux.HandleFunc("GET /sitemap.xml", func(w http.ResponseWriter, _ *http.Request) {
		body, err := store.BuildSitemapXML(origin)
		if err != nil {
			http.Error(w, "Failed to render sitemap.xml.", http.StatusInternalServerError)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Type", "application/xml; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(body)
	})

	return mux
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeJSONError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]any{
		"status":  status,
		"message": message,
		"data":    map[string]any{},
	})
}

// WriteStaticArchive writes companion static archive files (/data/...,
// /{edition}/report.md, /llms.txt, /sitemap.xml) into outDir for standalone
// static hosting.
func WriteStaticArchive(outDir string, store *Store, origin string) error {
	editions, err := store.ListEditions()
	if err != nil {
		return fmt.Errorf("list editions for static archive: %w", err)
	}
	allowed := AllowedFiles()

	for _, ed := range editions {
		for _, version := range ed.Versions {
			for _, name := range allowed {
				file, err := store.ReadFile(ed.Edition, version, name)
				if errors.Is(err, ErrNotFound) {
					continue
				}
				if err != nil {
					return fmt.Errorf("read %s/%s/%s: %w", ed.Edition, version, name, err)
				}
				if err := writeArchiveFile(filepath.Join(outDir, "data", ed.Edition, version, name), file.Data); err != nil {
					return err
				}
				if version == ed.LatestVersion {
					if err := writeArchiveFile(filepath.Join(outDir, "data", ed.Edition, "latest", name), file.Data); err != nil {
						return err
					}
					if name == "report.md" {
						if err := writeArchiveFile(filepath.Join(outDir, ed.Edition, "report.md"), file.Data); err != nil {
							return err
						}
					}
				}
			}
		}
	}

	llms, err := store.BuildLLMsTxt(origin)
	if err != nil {
		return fmt.Errorf("build llms.txt: %w", err)
	}
	if err := writeArchiveFile(filepath.Join(outDir, "llms.txt"), llms); err != nil {
		return err
	}

	sitemap, err := store.BuildSitemapXML(origin)
	if err != nil {
		return fmt.Errorf("build sitemap.xml: %w", err)
	}
	if err := writeArchiveFile(filepath.Join(outDir, "sitemap.xml"), sitemap); err != nil {
		return err
	}

	return nil
}

func writeArchiveFile(dst string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return err
	}
	return os.WriteFile(dst, data, 0o644)
}
