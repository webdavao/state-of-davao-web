// Package survey owns edition schema loading, revision hashing, answer
// validation, and response persistence for State of Davao Web.
package survey

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"regexp"
	"sort"
	"strings"
)

var editionCodePattern = regexp.MustCompile(`^[A-Za-z0-9._-]+$`)

// ErrEditionNotFound is returned when an edition code is invalid or its schema
// file does not exist in the store.
var ErrEditionNotFound = errors.New("unknown edition")

// Store loads survey edition schemas from an fs.FS.
type Store struct {
	fsys fs.FS
}

// NewStore creates a Store backed by fsys.
func NewStore(fsys fs.FS) *Store {
	return &Store{fsys: fsys}
}

// NewDirStore creates a Store reading directly from dir on every call so
// edits to schema/*.json take effect without restarting the server.
func NewDirStore(dir string) *Store {
	return NewStore(os.DirFS(dir))
}

// EditionSummary is returned by ListEditions.
type EditionSummary struct {
	Edition string `json:"edition"`
	Version string `json:"version"`
	Title   string `json:"title"`
	Status  string `json:"status"`
}

// Edition is the parsed survey instrument used for validation and submission.
type Edition struct {
	Edition  string    `json:"edition"`
	Version  string    `json:"version"`
	Title    string    `json:"title"`
	Status   string    `json:"status"`
	Sections []Section `json:"sections"`
	// Raw preserves every field from the schema JSON file (including closing,
	// descriptions, and any future fields) for revision hashing and HTTP serving.
	Raw map[string]any `json:"-"`
}

// Section groups related questions within an Edition.
type Section struct {
	Questions []Question `json:"questions"`
}

// Question defines a single survey question and its validation rules.
type Question struct {
	Key        string     `json:"key"`
	Type       string     `json:"type"`
	Role       string     `json:"role"`
	Required   bool       `json:"required"`
	AllowOther bool       `json:"allowOther"`
	Multiple   bool       `json:"multiple"`
	MinSelect  int        `json:"minSelect"`
	MaxSelect  int        `json:"maxSelect"`
	Options    []Option   `json:"options"`
	Rows       []KeyLabel `json:"rows"`
	Columns    []KeyLabel `json:"columns"`
	Scale      *Scale     `json:"scale"`
	ShowWhen   *ShowWhen  `json:"showWhen"`
}

// Option represents a selectable choice in single_choice/multi_choice questions.
type Option struct {
	Key string `json:"key"`
}

// KeyLabel represents a matrix row or column key.
type KeyLabel struct {
	Key string `json:"key"`
}

// Scale defines inclusive integer bounds for scale questions.
type Scale struct {
	Min int `json:"min"`
	Max int `json:"max"`
}

// ShowWhen controls conditional visibility of a question.
type ShowWhen struct {
	Question  string
	HasEquals bool
	Equals    []string
	HasNotEq  bool
	NotEquals []string
}

// UnmarshalJSON parses equals/notEquals as either a single string or a string slice.
func (s *ShowWhen) UnmarshalJSON(data []byte) error {
	var raw struct {
		Question  string          `json:"question"`
		Equals    json.RawMessage `json:"equals"`
		NotEquals json.RawMessage `json:"notEquals"`
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}
	s.Question = raw.Question
	if len(raw.Equals) > 0 && string(bytes.TrimSpace(raw.Equals)) != "null" {
		vals, err := parseGateTargets(raw.Equals)
		if err != nil {
			return fmt.Errorf("showWhen.equals: %w", err)
		}
		s.HasEquals = true
		s.Equals = vals
	}
	if len(raw.NotEquals) > 0 && string(bytes.TrimSpace(raw.NotEquals)) != "null" {
		vals, err := parseGateTargets(raw.NotEquals)
		if err != nil {
			return fmt.Errorf("showWhen.notEquals: %w", err)
		}
		s.HasNotEq = true
		s.NotEquals = vals
	}
	return nil
}

func parseGateTargets(raw json.RawMessage) ([]string, error) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) > 0 && trimmed[0] == '[' {
		var list []string
		if err := json.Unmarshal(trimmed, &list); err != nil {
			return nil, err
		}
		return list, nil
	}
	var single string
	if err := json.Unmarshal(trimmed, &single); err != nil {
		return nil, err
	}
	return []string{single}, nil
}

// AllQuestions returns all questions across every section in schema order.
func (e *Edition) AllQuestions() []Question {
	var out []Question
	for _, section := range e.Sections {
		out = append(out, section.Questions...)
	}
	return out
}

// Revision identifies the instrument a respondent actually saw using a
// canonical key-sorted JSON serialization with top-level "status" omitted.
type Revision struct {
	Hash string
	JSON string
}

// LoadEdition validates code against path traversal, reads <code>.json from
// the store, and returns the parsed Edition alongside the raw JSON bytes.
func (s *Store) LoadEdition(code string) (*Edition, []byte, error) {
	if !editionCodePattern.MatchString(code) {
		return nil, nil, ErrEditionNotFound
	}
	rawBytes, err := fs.ReadFile(s.fsys, code+".json")
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil, nil, ErrEditionNotFound
		}
		return nil, nil, err
	}

	var edition Edition
	if err := json.Unmarshal(rawBytes, &edition); err != nil {
		return nil, nil, fmt.Errorf("parse edition %q: %w", code, err)
	}

	dec := json.NewDecoder(bytes.NewReader(rawBytes))
	dec.UseNumber()
	var doc map[string]any
	if err := dec.Decode(&doc); err != nil {
		return nil, nil, fmt.Errorf("decode edition %q document: %w", code, err)
	}
	edition.Raw = doc

	return &edition, rawBytes, nil
}

// ListEditions returns summaries for all valid *.json editions in the store,
// sorted descending by edition code.
func (s *Store) ListEditions() ([]EditionSummary, error) {
	entries, err := fs.ReadDir(s.fsys, ".")
	if err != nil {
		return nil, err
	}
	out := make([]EditionSummary, 0, len(entries))
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".json") {
			continue
		}
		code := strings.TrimSuffix(entry.Name(), ".json")
		edition, _, err := s.LoadEdition(code)
		if err != nil {
			continue
		}
		out = append(out, EditionSummary{
			Edition: edition.Edition,
			Version: edition.Version,
			Title:   edition.Title,
			Status:  edition.Status,
		})
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].Edition > out[j].Edition
	})
	return out, nil
}

// RevisionOf computes the canonical SHA-256 revision hash and JSON for rawDoc
// with top-level "status" removed (draft -> open -> closed is not a new revision).
func RevisionOf(rawDoc map[string]any) (Revision, error) {
	instrument := make(map[string]any, len(rawDoc))
	for k, v := range rawDoc {
		if k != "status" {
			instrument[k] = v
		}
	}
	var buf bytes.Buffer
	if err := writeCanonicalJSON(&buf, instrument); err != nil {
		return Revision{}, err
	}
	canonical := buf.String()
	sum := sha256.Sum256([]byte(canonical))
	return Revision{
		Hash: hex.EncodeToString(sum[:]),
		JSON: canonical,
	}, nil
}

// writeCanonicalJSON matches JavaScript's JSON.stringify with sorted object keys
// and no HTML escaping so SHA-256 hashes match the JS hook and test suite.
func writeCanonicalJSON(buf *bytes.Buffer, v any) error {
	switch val := v.(type) {
	case nil:
		buf.WriteString("null")
		return nil
	case bool:
		if val {
			buf.WriteString("true")
		} else {
			buf.WriteString("false")
		}
		return nil
	case json.Number:
		buf.WriteString(val.String())
		return nil
	case string:
		return writeUnescapedJSON(buf, val)
	case []any:
		buf.WriteByte('[')
		for i, item := range val {
			if i > 0 {
				buf.WriteByte(',')
			}
			if err := writeCanonicalJSON(buf, item); err != nil {
				return err
			}
		}
		buf.WriteByte(']')
		return nil
	case map[string]any:
		keys := make([]string, 0, len(val))
		for k := range val {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		buf.WriteByte('{')
		first := true
		for _, k := range keys {
			if !first {
				buf.WriteByte(',')
			}
			first = false
			if err := writeUnescapedJSON(buf, k); err != nil {
				return err
			}
			buf.WriteByte(':')
			if err := writeCanonicalJSON(buf, val[k]); err != nil {
				return err
			}
		}
		buf.WriteByte('}')
		return nil
	default:
		// Fallback for numeric types constructed in Go tests (int, float64, etc.).
		return writeUnescapedJSON(buf, val)
	}
}

func writeUnescapedJSON(buf *bytes.Buffer, v any) error {
	var tmp bytes.Buffer
	enc := json.NewEncoder(&tmp)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(v); err != nil {
		return err
	}
	b := tmp.Bytes()
	if len(b) > 0 && b[len(b)-1] == '\n' {
		b = b[:len(b)-1]
	}
	buf.Write(b)
	return nil
}
