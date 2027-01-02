// Package results serves immutable, pre-aggregated survey edition releases
// from an fs.FS archive without touching PocketBase's database.
package results

import (
	"bytes"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io/fs"
	"mime"
	"net/http"
	"os"
	"path"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

var (
	editionCodePattern = regexp.MustCompile(`^[0-9]{4}$`)
	versionPattern     = regexp.MustCompile(`^v([1-9][0-9]*)$`)
)

// ErrNotFound is returned when a requested edition, version, or file does not
// exist or is not allowed to be served.
var ErrNotFound = errors.New("results resource not found")

// allowedFileContentTypes strictly allowlists downloadable release artifacts
// and defines their served Content-Type headers.
var allowedFileContentTypes = map[string]string{
	"aggregates.csv": "text/csv; charset=utf-8",
	"codebook.json":  "application/json; charset=utf-8",
	"report.json":    "application/json; charset=utf-8",
	"report.md":      "text/markdown; charset=utf-8",
	"methodology.md": "text/markdown; charset=utf-8",
	"disclosure.md":  "text/markdown; charset=utf-8",
	"manifest.json":  "application/json; charset=utf-8",
	"README.md":      "text/markdown; charset=utf-8",
}

// AllowedFiles returns a sorted copy of the allowlisted downloadable filenames.
func AllowedFiles() []string {
	out := make([]string, 0, len(allowedFileContentTypes))
	for name := range allowedFileContentTypes {
		out = append(out, name)
	}
	sort.Strings(out)
	return out
}

// IsValidEditionCode reports whether code matches a four-digit edition year.
func IsValidEditionCode(code string) bool {
	return editionCodePattern.MatchString(code)
}

// License identifies the open-data license metadata stored in manifest.json.
type License struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

// EditionSummary is the public summary returned by ListEditions.
type EditionSummary struct {
	Edition           string   `json:"edition"`
	Title             string   `json:"title"`
	LatestVersion     string   `json:"latestVersion"`
	Versions          []string `json:"versions"`
	PublishedAt       string   `json:"publishedAt"`
	FieldworkLabel    string   `json:"fieldworkLabel"`
	VerifiedResponses int      `json:"verifiedResponses"`
	License           License  `json:"license"`
	HasFrozenSite     bool     `json:"hasFrozenSite"`
}

// EditionPayload is returned by GET /api/results/{edition}.
type EditionPayload struct {
	Edition       string          `json:"edition"`
	LatestVersion string          `json:"latestVersion"`
	Versions      []string        `json:"versions"`
	Manifest      json.RawMessage `json:"manifest"`
	Report        json.RawMessage `json:"report"`
}

// ResolvedFile contains the resolved version, content type, and bytes for a
// downloadable release file.
type ResolvedFile struct {
	Edition         string
	ResolvedVersion string
	IsLatest        bool
	Filename        string
	ContentType     string
	Data            []byte
}

type manifestMeta struct {
	Title             string  `json:"title"`
	PublishedAt       string  `json:"publishedAt"`
	FieldworkLabel    string  `json:"fieldworkLabel"`
	VerifiedResponses int     `json:"verifiedResponses"`
	License           License `json:"license"`
}

var frozenAssetContentTypes = map[string]string{
	".css":         "text/css; charset=utf-8",
	".js":          "text/javascript; charset=utf-8",
	".mjs":         "text/javascript; charset=utf-8",
	".woff2":       "font/woff2",
	".woff":        "font/woff",
	".svg":         "image/svg+xml",
	".png":         "image/png",
	".jpg":         "image/jpeg",
	".jpeg":        "image/jpeg",
	".webp":        "image/webp",
	".ico":         "image/x-icon",
	".json":        "application/json; charset=utf-8",
	".webmanifest": "application/manifest+json; charset=utf-8",
}

// Store discovers and serves immutable published editions from an fs.FS.
type Store struct {
	fsys fs.FS
}

// NewFSStore creates a Store backed by fsys. A nil fsys creates an empty store.
func NewFSStore(fsys fs.FS) *Store {
	return &Store{fsys: fsys}
}

// NewDirStore creates a Store reading published editions directly from dir.
func NewDirStore(dir string) *Store {
	return NewFSStore(os.DirFS(dir))
}

func parseVersionNum(version string) (int, bool) {
	m := versionPattern.FindStringSubmatch(version)
	if len(m) != 2 {
		return 0, false
	}
	n, err := strconv.Atoi(m[1])
	if err != nil || n < 1 {
		return 0, false
	}
	return n, true
}

func isValidJSONObject(data []byte) bool {
	trimmed := bytes.TrimSpace(data)
	if len(trimmed) == 0 || trimmed[0] != '{' {
		return false
	}
	return json.Valid(trimmed)
}

func (s *Store) readRegularFile(relPath string) ([]byte, error) {
	if s.fsys == nil {
		return nil, fs.ErrNotExist
	}
	info, err := fs.Stat(s.fsys, relPath)
	if err != nil {
		return nil, err
	}
	if info.IsDir() || !info.Mode().IsRegular() {
		return nil, fs.ErrNotExist
	}
	return fs.ReadFile(s.fsys, relPath)
}

func (s *Store) readValidReleaseJSON(edition, version string) (manifestBytes, reportBytes []byte, ok bool) {
	mBytes, err := s.readRegularFile(path.Join(edition, "data", version, "manifest.json"))
	if err != nil || !isValidJSONObject(mBytes) {
		return nil, nil, false
	}
	rBytes, err := s.readRegularFile(path.Join(edition, "data", version, "report.json"))
	if err != nil || !isValidJSONObject(rBytes) {
		return nil, nil, false
	}
	return mBytes, rBytes, true
}

func (s *Store) discoverVersions(edition string) ([]string, error) {
	if s.fsys == nil || !editionCodePattern.MatchString(edition) {
		return nil, ErrNotFound
	}
	entries, err := fs.ReadDir(s.fsys, path.Join(edition, "data"))
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil, ErrNotFound
		}
		return nil, err
	}

	type verEntry struct {
		name string
		num  int
	}
	var found []verEntry
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		num, ok := parseVersionNum(entry.Name())
		if !ok {
			continue
		}
		if _, _, valid := s.readValidReleaseJSON(edition, entry.Name()); !valid {
			continue
		}
		found = append(found, verEntry{name: entry.Name(), num: num})
	}
	if len(found) == 0 {
		return nil, ErrNotFound
	}
	sort.Slice(found, func(i, j int) bool {
		return found[i].num < found[j].num
	})

	versions := make([]string, len(found))
	for i, v := range found {
		versions[i] = v.name
	}
	return versions, nil
}

// ListEditions returns summaries for all valid published editions, sorted
// descending by edition year. It always returns a non-nil slice.
func (s *Store) ListEditions() ([]EditionSummary, error) {
	out := make([]EditionSummary, 0)
	if s.fsys == nil {
		return out, nil
	}

	entries, err := fs.ReadDir(s.fsys, ".")
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return out, nil
		}
		return nil, err
	}

	for _, entry := range entries {
		if !entry.IsDir() || !editionCodePattern.MatchString(entry.Name()) {
			continue
		}
		edition := entry.Name()
		versions, err := s.discoverVersions(edition)
		if err != nil {
			if errors.Is(err, ErrNotFound) {
				continue
			}
			return nil, err
		}
		latest := versions[len(versions)-1]
		mBytes, _, ok := s.readValidReleaseJSON(edition, latest)
		if !ok {
			continue
		}
		var meta manifestMeta
		if err := json.Unmarshal(mBytes, &meta); err != nil {
			continue
		}
		out = append(out, EditionSummary{
			Edition:           edition,
			Title:             meta.Title,
			LatestVersion:     latest,
			Versions:          versions,
			PublishedAt:       meta.PublishedAt,
			FieldworkLabel:    meta.FieldworkLabel,
			VerifiedResponses: meta.VerifiedResponses,
			License:           meta.License,
			HasFrozenSite:     s.HasFrozenSite(edition),
		})
	}

	sort.Slice(out, func(i, j int) bool {
		return out[i].Edition > out[j].Edition
	})
	return out, nil
}

// LoadEdition returns the manifest and report JSON for edition at version
// (empty string or "latest" resolves to the highest discovered version).
func (s *Store) LoadEdition(edition, version string) (*EditionPayload, error) {
	versions, err := s.discoverVersions(edition)
	if err != nil {
		return nil, err
	}
	latest := versions[len(versions)-1]

	resolved, err := resolveVersion(versions, latest, version, true)
	if err != nil {
		return nil, err
	}

	mBytes, rBytes, ok := s.readValidReleaseJSON(edition, resolved)
	if !ok {
		return nil, ErrNotFound
	}
	return &EditionPayload{
		Edition:       edition,
		LatestVersion: latest,
		Versions:      versions,
		Manifest:      json.RawMessage(bytes.TrimSpace(mBytes)),
		Report:        json.RawMessage(bytes.TrimSpace(rBytes)),
	}, nil
}

// ReadFile reads an allowlisted release file for edition and version.
// Passing version == "latest" resolves to the latest version and sets
// IsLatest = true on the returned ResolvedFile.
func (s *Store) ReadFile(edition, version, filename string) (*ResolvedFile, error) {
	contentType, allowed := allowedFileContentTypes[filename]
	if !allowed {
		return nil, ErrNotFound
	}

	versions, err := s.discoverVersions(edition)
	if err != nil {
		return nil, err
	}
	latest := versions[len(versions)-1]

	isLatest := version == "latest"
	resolved, err := resolveVersion(versions, latest, version, false)
	if err != nil {
		return nil, err
	}

	data, err := s.readRegularFile(path.Join(edition, "data", resolved, filename))
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &ResolvedFile{
		Edition:         edition,
		ResolvedVersion: resolved,
		IsLatest:        isLatest,
		Filename:        filename,
		ContentType:     contentType,
		Data:            data,
	}, nil
}

// HasFrozenSite reports whether edition has a frozen static site index page at
// <edition>/site/index.html.
func (s *Store) HasFrozenSite(edition string) bool {
	if s.fsys == nil || !IsValidEditionCode(edition) {
		return false
	}
	info, err := fs.Stat(s.fsys, path.Join(edition, "site", "index.html"))
	return err == nil && !info.IsDir() && info.Mode().IsRegular()
}

// ReadFrozenPage reads a frozen static HTML page for edition. Valid page values
// are "" (<edition>/site/index.html) and "data" (<edition>/site/data/index.html).
func (s *Store) ReadFrozenPage(edition, page string) ([]byte, error) {
	if s.fsys == nil || !IsValidEditionCode(edition) {
		return nil, ErrNotFound
	}
	var rel string
	switch page {
	case "":
		rel = path.Join(edition, "site", "index.html")
	case "data":
		rel = path.Join(edition, "site", "data", "index.html")
	default:
		return nil, ErrNotFound
	}
	data, err := s.readRegularFile(rel)
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return data, nil
}

// ReadFrozenAsset reads a static asset from <edition>/site/_assets/<relPath>
// and returns its bytes and Content-Type. Traversal segments, leading slashes,
// backslashes, empty paths, and directories return ErrNotFound.
func (s *Store) ReadFrozenAsset(edition, relPath string) ([]byte, string, error) {
	if s.fsys == nil || !IsValidEditionCode(edition) {
		return nil, "", ErrNotFound
	}
	cleanRel, ok := sanitizeFrozenAssetPath(relPath)
	if !ok {
		return nil, "", ErrNotFound
	}
	data, err := s.readRegularFile(path.Join(edition, "site", "_assets", cleanRel))
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil, "", ErrNotFound
		}
		return nil, "", err
	}
	return data, contentTypeForAsset(cleanRel, data), nil
}

func sanitizeFrozenAssetPath(relPath string) (string, bool) {
	if relPath == "" || strings.HasPrefix(relPath, "/") || strings.ContainsAny(relPath, "\\\x00") {
		return "", false
	}
	for _, seg := range strings.Split(relPath, "/") {
		if seg == "" || seg == "." || seg == ".." {
			return "", false
		}
	}
	if !fs.ValidPath(relPath) || path.Clean(relPath) != relPath {
		return "", false
	}
	return relPath, true
}

func contentTypeForAsset(relPath string, data []byte) string {
	ext := strings.ToLower(path.Ext(relPath))
	if ct, ok := frozenAssetContentTypes[ext]; ok {
		return ct
	}
	if ext != "" {
		if ct := mime.TypeByExtension(ext); ct != "" {
			return ct
		}
	}
	return http.DetectContentType(data)
}

// ReadLatestReport reads report.md from the latest release of edition.
func (s *Store) ReadLatestReport(edition string) (*ResolvedFile, error) {
	return s.ReadFile(edition, "latest", "report.md")
}

func resolveVersion(versions []string, latest, requested string, allowEmpty bool) (string, error) {
	if requested == "" {
		if allowEmpty {
			return latest, nil
		}
		return "", ErrNotFound
	}
	if requested == "latest" {
		return latest, nil
	}
	if _, ok := parseVersionNum(requested); !ok {
		return "", ErrNotFound
	}
	for _, v := range versions {
		if v == requested {
			return v, nil
		}
	}
	return "", ErrNotFound
}

func normalizeOrigin(origin string) string {
	return strings.TrimRight(strings.TrimSpace(origin), "/")
}

// BuildLLMsTxt renders /llms.txt for the State of Davao Web site using origin.
func (s *Store) BuildLLMsTxt(origin string) ([]byte, error) {
	base := normalizeOrigin(origin)
	editions, err := s.ListEditions()
	if err != nil {
		return nil, err
	}

	var b strings.Builder
	b.WriteString("# State of Davao Web\n\n")
	b.WriteString("> Opt-in community survey of web developers in Davao, run by webDavao / PWA Pilipinas.\n")
	b.WriteString("> Published results contain aggregate-only open data released under CC BY 4.0.\n\n")
	b.WriteString("## Site\n\n")
	fmt.Fprintf(&b, "- Home: %s/\n", base)
	fmt.Fprintf(&b, "- Editions: %s/editions\n", base)
	fmt.Fprintf(&b, "- Survey: %s/survey\n", base)

	if len(editions) > 0 {
		b.WriteString("\n## Published Editions\n")
		for _, ed := range editions {
			title := ed.Title
			if title == "" {
				title = "State of Davao Web " + ed.Edition
			}
			fmt.Fprintf(&b, "\n### %s (%s)\n\n", title, ed.LatestVersion)
			fmt.Fprintf(&b, "- Results: %s/%s\n", base, ed.Edition)
			fmt.Fprintf(&b, "- Report (Markdown): %s/%s/report.md\n", base, ed.Edition)
			fmt.Fprintf(&b, "- Data downloads: %s/%s/data\n", base, ed.Edition)
			fmt.Fprintf(&b, "- Latest manifest: %s/data/%s/latest/manifest.json\n", base, ed.Edition)
		}
	}

	return []byte(b.String()), nil
}

type sitemapURLSet struct {
	XMLName xml.Name     `xml:"urlset"`
	Xmlns   string       `xml:"xmlns,attr"`
	URLs    []sitemapURL `xml:"url"`
}

type sitemapURL struct {
	Loc string `xml:"loc"`
}

// BuildSitemapXML renders /sitemap.xml using origin and all published editions.
func (s *Store) BuildSitemapXML(origin string) ([]byte, error) {
	base := normalizeOrigin(origin)
	editions, err := s.ListEditions()
	if err != nil {
		return nil, err
	}

	urls := []sitemapURL{
		{Loc: base + "/"},
		{Loc: base + "/editions"},
	}
	for _, ed := range editions {
		urls = append(urls,
			sitemapURL{Loc: base + "/" + ed.Edition},
			sitemapURL{Loc: base + "/" + ed.Edition + "/data"},
		)
	}

	doc := sitemapURLSet{
		Xmlns: "http://www.sitemaps.org/schemas/sitemap/0.9",
		URLs:  urls,
	}
	body, err := xml.MarshalIndent(doc, "", "  ")
	if err != nil {
		return nil, err
	}
	return append([]byte(xml.Header), append(body, '\n')...), nil
}
