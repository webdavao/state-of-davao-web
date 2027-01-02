package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/nedpals/pbssr"
	"github.com/nedpals/pbssr/fetch"
	"github.com/nedpals/pbssr/prerender"
	"github.com/spf13/cobra"

	"github.com/webdavao/state-of-davao-web/backend/results"
	"github.com/webdavao/state-of-davao-web/backend/server"
	"github.com/webdavao/state-of-davao-web/backend/survey"
)

var (
	rootAssetPathPattern    = regexp.MustCompile(`/[A-Za-z0-9._~/@-]+`)
	relativeImportPattern   = regexp.MustCompile(`(\.{1,2}/[A-Za-z0-9._~/@-]+)`)
	cssURLPattern           = regexp.MustCompile(`url\(\s*["']?([^"')?#]+)["']?\s*\)`)
	quotedAssetsPattern     = regexp.MustCompile(`(["'\x60])(assets/[A-Za-z0-9._~/@-]+)(["'\x60])`)
	preloadAssetsURLPattern = regexp.MustCompile(`function\(([A-Za-z_$][A-Za-z0-9_$]*)\)\{return(["'\x60])/(["'\x60])\+([A-Za-z_$][A-Za-z0-9_$]*)\}`)
)

// reservedRootFiles are root-level files served directly by the host rather than
// copied into an edition's frozen _assets/ directory.
var reservedRootFiles = map[string]bool{
	"index.html":             true,
	"robots.txt":             true,
	"sitemap.xml":            true,
	"frontend-manifest.json": true,
}

type prerenderConfig struct {
	OutDir    string
	Origin    string
	Edition   string
	SchemaDir  string
	ReportsDir string
	PublicDir  string
	PublicFS  fs.FS
	ReportsFS fs.FS
}

func newPrerenderCmd() *cobra.Command {
	var cfg prerenderConfig

	cmd := &cobra.Command{
		Use:   "prerender",
		Short: "Export a static archive or freeze a single edition snapshot",
		RunE: func(cmd *cobra.Command, _ []string) error {
			cfg.Edition = strings.TrimSpace(cfg.Edition)
			cfg.OutDir = strings.TrimSpace(cfg.OutDir)
			cfg.ReportsDir = strings.TrimSpace(cfg.ReportsDir)
			if cfg.Edition != "" {
				if !results.IsValidEditionCode(cfg.Edition) {
					return fmt.Errorf("invalid --edition %q: must be a 4-digit year", cfg.Edition)
				}
				if cfg.OutDir == "" {
					cfg.OutDir = filepath.Join(cfg.ReportsDir, cfg.Edition, "site")
				}
			} else if cfg.OutDir == "" {
				return errors.New("--out is required when --edition is not set")
			}
			return runPrerender(cmd.Context(), cfg)
		},
	}

	flags := cmd.Flags()
	flags.StringVar(&cfg.OutDir, "out", "", "destination directory (required unless --edition is set; defaults to <reports-dir>/<edition>/site)")
	flags.StringVar(&cfg.Edition, "edition", "", "freeze a single edition year into a self-contained site snapshot")
	flags.StringVar(&cfg.Origin, "origin", server.DefaultOrigin, "canonical public origin for prerendered pages, llms.txt, and sitemap.xml")
	flags.StringVar(&cfg.SchemaDir, "schema-dir", "backend/schema", "directory containing survey edition JSON schemas")
	flags.StringVar(&cfg.ReportsDir, "reports-dir", "reports", "directory containing published edition data releases and frozen sites")
	flags.StringVar(&cfg.PublicDir, "public-dir", "frontend/dist", "directory containing built frontend assets")

	return cmd
}

func runPrerender(ctx context.Context, cfg prerenderConfig) error {
	if ctx == nil {
		ctx = context.Background()
	}

	edition := strings.TrimSpace(cfg.Edition)
	reportsDir := strings.TrimSpace(cfg.ReportsDir)
	outDir := strings.TrimSpace(cfg.OutDir)
	if edition != "" {
		if !results.IsValidEditionCode(edition) {
			return fmt.Errorf("invalid edition %q: must be a 4-digit year", edition)
		}
		if outDir == "" {
			outDir = filepath.Join(reportsDir, edition, "site")
		}
	} else if outDir == "" {
		return errors.New("OutDir is required when Edition is empty")
	}

	origin := strings.TrimSpace(cfg.Origin)
	if origin == "" {
		origin = server.DefaultOrigin
	}

	surveyStore := survey.NewDirStore(cfg.SchemaDir)
	var resultsStore *results.Store
	if cfg.ReportsFS != nil {
		resultsStore = results.NewFSStore(cfg.ReportsFS)
	} else {
		resultsStore = results.NewDirStore(reportsDir)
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

	if edition != "" {
		return runEditionFreeze(ctx, site, resultsStore, edition, origin, outDir)
	}

	editions, err := resultsStore.ListEditions()
	if err != nil {
		return fmt.Errorf("list published editions: %w", err)
	}

	routes := []string{"/", "/editions/"}
	for _, ed := range editions {
		routes = append(routes, "/"+ed.Edition+"/", "/"+ed.Edition+"/data/")
	}

	if err := prerender.Export(ctx, site, prerender.Options{
		BaseURL:     origin,
		Routes:      routes,
		Destination: outDir,
	}); err != nil {
		return fmt.Errorf("prerender export: %w", err)
	}

	if err := results.WriteStaticArchive(outDir, resultsStore, origin); err != nil {
		return fmt.Errorf("write companion static archive: %w", err)
	}

	return nil
}

func runEditionFreeze(
	ctx context.Context,
	site *pbssr.Site,
	resultsStore *results.Store,
	edition string,
	origin string,
	outDir string,
) error {
	if _, err := resultsStore.LoadEdition(edition, ""); err != nil {
		return fmt.Errorf("load edition %s: %w", edition, err)
	}

	tmpDir, err := os.MkdirTemp("", "sodw-freeze-*")
	if err != nil {
		return fmt.Errorf("create temp export dir: %w", err)
	}
	defer os.RemoveAll(tmpDir)

	exportDir := filepath.Join(tmpDir, "export")
	routes := []string{"/" + edition + "/", "/" + edition + "/data/"}
	if err := prerender.Export(ctx, site, prerender.Options{
		BaseURL:     origin,
		Routes:      routes,
		Destination: exportDir,
	}); err != nil {
		return fmt.Errorf("prerender edition %s: %w", edition, err)
	}

	indexHTML, err := os.ReadFile(filepath.Join(exportDir, edition, "index.html"))
	if err != nil {
		return fmt.Errorf("read prerendered %s/index.html: %w", edition, err)
	}
	dataHTML, err := os.ReadFile(filepath.Join(exportDir, edition, "data", "index.html"))
	if err != nil {
		return fmt.Errorf("read prerendered %s/data/index.html: %w", edition, err)
	}

	absOut, err := filepath.Abs(outDir)
	if err != nil {
		return fmt.Errorf("resolve output dir %q: %w", outDir, err)
	}
	parent := filepath.Dir(absOut)
	if err := os.MkdirAll(parent, 0o755); err != nil {
		return fmt.Errorf("create output parent dir %q: %w", parent, err)
	}

	stageDir, err := os.MkdirTemp(parent, ".sodw-freeze-stage-*")
	if err != nil {
		return fmt.Errorf("create staging dir: %w", err)
	}
	removeStage := true
	defer func() {
		if removeStage {
			_ = os.RemoveAll(stageDir)
		}
	}()

	collector := newFrozenAssetCollector(site.StaticFS(), edition)
	rewrittenIndex := collector.rewriteContent(indexHTML)
	rewrittenData := collector.rewriteContent(dataHTML)

	if err := writeFileWithDir(filepath.Join(stageDir, "index.html"), rewrittenIndex); err != nil {
		return fmt.Errorf("write frozen index.html: %w", err)
	}
	if err := writeFileWithDir(filepath.Join(stageDir, "data", "index.html"), rewrittenData); err != nil {
		return fmt.Errorf("write frozen data/index.html: %w", err)
	}
	if err := collector.copyAndRewriteAll(stageDir); err != nil {
		return fmt.Errorf("collect frozen assets: %w", err)
	}

	if err := os.Chmod(stageDir, 0o755); err != nil {
		return fmt.Errorf("chmod staging dir: %w", err)
	}
	if err := atomicReplaceDir(absOut, stageDir); err != nil {
		return fmt.Errorf("publish frozen site to %q: %w", absOut, err)
	}
	removeStage = false
	return nil
}

type frozenAssetCollector struct {
	staticFS fs.FS
	edition  string
	seen     map[string]bool
	queue    []string
}

func newFrozenAssetCollector(staticFS fs.FS, edition string) *frozenAssetCollector {
	return &frozenAssetCollector{
		staticFS: staticFS,
		edition:  edition,
		seen:     make(map[string]bool),
	}
}

func (c *frozenAssetCollector) isCopyableAsset(rel string) bool {
	if c.staticFS == nil || rel == "" || strings.HasPrefix(rel, "/") || strings.ContainsAny(rel, "\\\x00") {
		return false
	}
	if reservedRootFiles[rel] {
		return false
	}
	for _, seg := range strings.Split(rel, "/") {
		if seg == "" || seg == "." || seg == ".." {
			return false
		}
	}
	if !fs.ValidPath(rel) || path.Clean(rel) != rel {
		return false
	}
	info, err := fs.Stat(c.staticFS, rel)
	return err == nil && !info.IsDir() && info.Mode().IsRegular()
}

func (c *frozenAssetCollector) enqueue(rel string) bool {
	if !c.isCopyableAsset(rel) {
		return false
	}
	if !c.seen[rel] {
		c.seen[rel] = true
		c.queue = append(c.queue, rel)
	}
	return true
}

func (c *frozenAssetCollector) rewriteContent(content []byte) []byte {
	matches := rootAssetPathPattern.FindAllIndex(content, -1)
	if len(matches) == 0 {
		return content
	}

	var buf bytes.Buffer
	last := 0
	changed := false
	prefix := "/" + c.edition + "/_assets/"

	for _, m := range matches {
		start, end := m[0], m[1]
		if start > 0 && !isAssetBoundaryBefore(content[start-1]) {
			continue
		}
		if end < len(content) && !isAssetBoundaryAfter(content[end]) {
			continue
		}
		rel := strings.TrimPrefix(string(content[start:end]), "/")
		if !c.enqueue(rel) {
			continue
		}
		buf.Write(content[last:start])
		buf.WriteString(prefix)
		buf.WriteString(rel)
		last = end
		changed = true
	}

	if !changed {
		return content
	}
	buf.Write(content[last:])
	return buf.Bytes()
}

func (c *frozenAssetCollector) discoverRelativeRefs(currentRel string, ext string, content []byte) {
	baseDir := path.Dir(currentRel)

	for _, m := range relativeImportPattern.FindAllSubmatch(content, -1) {
		ref := string(m[1])
		resolved := resolveRelativeAsset(baseDir, ref)
		c.enqueue(resolved)
	}

	if ext == ".css" {
		for _, m := range cssURLPattern.FindAllSubmatch(content, -1) {
			raw := strings.TrimSpace(string(m[1]))
			if raw == "" ||
				strings.HasPrefix(raw, "/") ||
				strings.HasPrefix(raw, "data:") ||
				strings.HasPrefix(raw, "blob:") ||
				strings.HasPrefix(raw, "http://") ||
				strings.HasPrefix(raw, "https://") {
				continue
			}
			resolved := resolveRelativeAsset(baseDir, raw)
			c.enqueue(resolved)
		}
	}

	if ext == ".js" || ext == ".mjs" {
		for _, m := range quotedAssetsPattern.FindAllSubmatch(content, -1) {
			if bytes.Equal(m[1], m[3]) {
				c.enqueue(string(m[2]))
			}
		}
	}
}

func (c *frozenAssetCollector) rewriteJSAssets(content []byte) []byte {
	prefix := "/" + c.edition + "/_assets/"

	content = preloadAssetsURLPattern.ReplaceAllFunc(content, func(match []byte) []byte {
		m := preloadAssetsURLPattern.FindSubmatch(match)
		if len(m) != 5 || !bytes.Equal(m[2], m[3]) || !bytes.Equal(m[1], m[4]) {
			return match
		}
		p := string(m[1])
		return []byte(fmt.Sprintf(`function(%s){return %s.startsWith("/")?%s:"/"+%s}`, p, p, p, p))
	})

	return quotedAssetsPattern.ReplaceAllFunc(content, func(match []byte) []byte {
		m := quotedAssetsPattern.FindSubmatch(match)
		if len(m) != 4 || !bytes.Equal(m[1], m[3]) {
			return match
		}
		rel := string(m[2])
		if !c.enqueue(rel) {
			return match
		}
		q := string(m[1])
		return []byte(q + prefix + rel + q)
	})
}

func (c *frozenAssetCollector) copyAndRewriteAll(stageDir string) error {
	for i := 0; i < len(c.queue); i++ {
		rel := c.queue[i]
		data, err := fs.ReadFile(c.staticFS, rel)
		if err != nil {
			return fmt.Errorf("read static asset %q: %w", rel, err)
		}

		ext := strings.ToLower(path.Ext(rel))
		switch ext {
		case ".js", ".mjs":
			c.discoverRelativeRefs(rel, ext, data)
			data = c.rewriteJSAssets(data)
			data = c.rewriteContent(data)
		case ".css", ".webmanifest":
			c.discoverRelativeRefs(rel, ext, data)
			data = c.rewriteContent(data)
		}

		dst := filepath.Join(stageDir, "_assets", filepath.FromSlash(rel))
		if err := writeFileWithDir(dst, data); err != nil {
			return fmt.Errorf("write frozen asset %q: %w", rel, err)
		}
	}
	return nil
}

func resolveRelativeAsset(baseDir, ref string) string {
	var joined string
	if baseDir == "." {
		joined = path.Clean(ref)
	} else {
		joined = path.Clean(path.Join(baseDir, ref))
	}
	if strings.HasPrefix(joined, "../") || joined == ".." || strings.HasPrefix(joined, "/") {
		return ""
	}
	return joined
}

func isAssetBoundaryBefore(b byte) bool {
	switch b {
	case ' ', '\t', '\n', '\r', '"', '\'', '`', '(', ',', '=', ';', '[', '{':
		return true
	default:
		return false
	}
}

func isAssetBoundaryAfter(b byte) bool {
	switch b {
	case ' ', '\t', '\n', '\r', '"', '\'', '`', ')', ',', ';', '?', '#', '<', '>', ']', '}':
		return true
	default:
		return false
	}
}

func writeFileWithDir(dst string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return err
	}
	return os.WriteFile(dst, data, 0o644)
}

func atomicReplaceDir(dest, stage string) error {
	info, err := os.Stat(dest)
	if errors.Is(err, os.ErrNotExist) {
		return os.Rename(stage, dest)
	}
	if err != nil {
		return err
	}
	if !info.IsDir() {
		return fmt.Errorf("destination %q exists and is not a directory", dest)
	}

	backup := filepath.Join(filepath.Dir(dest), ".sodw-freeze-backup-"+filepath.Base(stage))
	if err := os.Rename(dest, backup); err != nil {
		return err
	}
	if err := os.Rename(stage, dest); err != nil {
		_ = os.Rename(backup, dest)
		return err
	}
	_ = os.RemoveAll(backup)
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
