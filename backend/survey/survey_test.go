package survey_test

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"math"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"

	validation "github.com/pocketbase/ozzo-validation/v4"

	"github.com/webdavao/state-of-davao-web/backend/survey"
)

func loadReal2026(t *testing.T) (*survey.Edition, []byte) {
	t.Helper()
	store := survey.NewDirStore(filepath.Join("..", "schema"))
	ed, raw, err := store.LoadEdition("2026")
	if err != nil {
		t.Fatalf("LoadEdition(2026): %v", err)
	}
	return ed, raw
}

func byKey(t *testing.T, ed *survey.Edition, key string) survey.Question {
	t.Helper()
	for _, q := range ed.AllQuestions() {
		if q.Key == key {
			return q
		}
	}
	t.Fatalf("question %q not found in edition %s", key, ed.Edition)
	return survey.Question{}
}

func validAnswers(ed *survey.Edition) map[string]any {
	a := map[string]any{
		"ai_used":            "no",
		"hiring_involvement": "no",
	}
	for _, q := range ed.AllQuestions() {
		if _, ok := a[q.Key]; ok {
			continue
		}
		if !survey.IsVisible(q, a) {
			continue
		}
		switch q.Type {
		case "boolean":
			a[q.Key] = true
		case "single_choice":
			a[q.Key] = q.Options[0].Key
		case "multi_choice":
			n := max(2, q.MinSelect)
			if q.MaxSelect > 0 && n > q.MaxSelect {
				n = q.MaxSelect
			}
			vals := make([]any, 0, n)
			for i := 0; i < n; i++ {
				vals = append(vals, q.Options[i].Key)
			}
			a[q.Key] = vals
		case "scale":
			a[q.Key] = float64(q.Scale.Max)
		case "text", "long_text":
			a[q.Key] = "sample " + q.Key
		case "matrix":
			m := make(map[string]any, len(q.Rows))
			for _, r := range q.Rows {
				m[r.Key] = q.Columns[0].Key
			}
			a[q.Key] = m
		case "email":
			a[q.Key] = "Nate@Example.COM"
		}
	}
	return a
}

func assertValidationCode(t *testing.T, err error, field, wantCode string) {
	t.Helper()
	if err == nil {
		t.Fatalf("expected validation error %s=%s, got nil", field, wantCode)
	}
	var vErrs validation.Errors
	if !errors.As(err, &vErrs) {
		t.Fatalf("expected validation.Errors, got %T: %v", err, err)
	}
	fieldErr, ok := vErrs[field]
	if !ok {
		t.Fatalf("expected error for field %q, got %v", field, vErrs)
	}
	var codeErr validation.Error
	if !errors.As(fieldErr, &codeErr) {
		t.Fatalf("expected validation.Error for %q, got %T: %v", field, fieldErr, fieldErr)
	}
	if codeErr.Code() != wantCode {
		t.Fatalf("field %q: got code %q (%s), want %q", field, codeErr.Code(), codeErr.Message(), wantCode)
	}
}

func TestRevisionOfMatchesIndependentJSAndIgnoresStatus(t *testing.T) {
	ed, raw := loadReal2026(t)
	rev, err := survey.RevisionOf(ed.Raw)
	if err != nil {
		t.Fatalf("RevisionOf: %v", err)
	}

	// Self-verifying SHA-256 of canonical JSON.
	sum := sha256.Sum256([]byte(rev.JSON))
	if got := hex.EncodeToString(sum[:]); got != rev.Hash {
		t.Fatalf("hash mismatch: got %s, sha256(json)=%s", rev.Hash, got)
	}

	// Changing status must not change revision hash or JSON.
	copied := make(map[string]any, len(ed.Raw))
	for k, v := range ed.Raw {
		copied[k] = v
	}
	copied["status"] = "draft"
	revDraft, err := survey.RevisionOf(copied)
	if err != nil {
		t.Fatalf("RevisionOf(draft): %v", err)
	}
	if revDraft.Hash != rev.Hash || revDraft.JSON != rev.JSON {
		t.Fatalf("status change altered revision: open=%s draft=%s", rev.Hash, revDraft.Hash)
	}

	// Cross-check byte-for-byte against Node's JSON.stringify canonicalizer
	// (the exact algorithm in tests/api.spec.ts).
	if nodeBin, err := exec.LookPath("node"); err == nil {
		script := `
const fs = require('node:fs');
const crypto = require('node:crypto');
function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}
const doc = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
delete doc.status;
process.stdout.write(crypto.createHash('sha256').update(canonical(doc)).digest('hex'));
`
		out, err := exec.Command(nodeBin, "-e", script, filepath.Join("..", "schema", "2026.json")).Output()
		if err != nil {
			t.Fatalf("node canonical hash: %v", err)
		}
		if want := string(out); rev.Hash != want {
			t.Fatalf("RevisionOf hash mismatch vs JS:\n got: %s\nwant: %s", rev.Hash, want)
		}
	}

	// Raw schema preserves closing and has no filloutId.
	if strings.Contains(string(raw), "filloutId") {
		t.Fatalf("2026.json unexpectedly contains filloutId")
	}
	var parsed map[string]any
	if err := json.Unmarshal(raw, &parsed); err != nil {
		t.Fatalf("unmarshal raw: %v", err)
	}
	if _, ok := parsed["closing"]; !ok {
		t.Fatalf("expected closing block in raw schema")
	}
}

func TestListEditionsAndPathTraversal(t *testing.T) {
	fsys := fstest.MapFS{
		"2025.json":    {Data: []byte(`{"edition":"2025","version":"2025.1","title":"Survey 2025","status":"closed","sections":[]}`)},
		"2026.json":    {Data: []byte(`{"edition":"2026","version":"2026.2","title":"Survey 2026","status":"open","sections":[]}`)},
		"broken.json":  {Data: []byte(`{not json`)},
		"notes.txt":    {Data: []byte(`ignore`)},
		"sub/2027.json": {Data: []byte(`{"edition":"2027","version":"2027.1","title":"Sub","status":"draft","sections":[]}`)},
	}
	store := survey.NewStore(fsys)

	editions, err := store.ListEditions()
	if err != nil {
		t.Fatalf("ListEditions: %v", err)
	}
	if len(editions) != 2 {
		t.Fatalf("got %d editions, want 2: %+v", len(editions), editions)
	}
	if editions[0].Edition != "2026" || editions[1].Edition != "2025" {
		t.Fatalf("expected descending order [2026 2025], got [%s %s]", editions[0].Edition, editions[1].Edition)
	}

	for _, bad := range []string{"", "../2026", "sub/2027", "2026\\foo", "2026?x=1", "2026\x00"} {
		if _, _, err := store.LoadEdition(bad); !errors.Is(err, survey.ErrEditionNotFound) {
			t.Fatalf("LoadEdition(%q): got err %v, want ErrEditionNotFound", bad, err)
		}
	}
}

func TestBuildRowsValidationRules(t *testing.T) {
	ed, _ := loadReal2026(t)

	t.Run("valid full payload diverts email", func(t *testing.T) {
		built, err := survey.BuildRows(ed, validAnswers(ed))
		if err != nil {
			t.Fatalf("BuildRows: %v", err)
		}
		if built.Email != "nate@example.com" {
			t.Fatalf("got email %q, want nate@example.com", built.Email)
		}
		for _, r := range built.Rows {
			if r.QuestionKey == "report_email" {
				t.Fatalf("report_email leaked into rows: %+v", r)
			}
			if r.QuestionKey == "hiring_challenge" {
				t.Fatalf("hidden hiring_challenge leaked into rows")
			}
		}
	})

	t.Run("consent enforced by role even if required is false", func(t *testing.T) {
		clone := *ed
		sections := make([]survey.Section, len(ed.Sections))
		copy(sections, ed.Sections)
		for si := range sections {
			qs := make([]survey.Question, len(sections[si].Questions))
			copy(qs, sections[si].Questions)
			for qi := range qs {
				if qs[qi].Role == "consent" {
					qs[qi].Required = false
				}
			}
			sections[si].Questions = qs
		}
		clone.Sections = sections

		_, err := survey.BuildRows(&clone, map[string]any{})
		assertValidationCode(t, err, "consent", "validation_consent_required")

		a := validAnswers(&clone)
		a["consent"] = false
		_, err = survey.BuildRows(&clone, a)
		assertValidationCode(t, err, "consent", "validation_consent_required")
	})

	t.Run("heard_about required", func(t *testing.T) {
		a := validAnswers(ed)
		delete(a, "heard_about")
		_, err := survey.BuildRows(ed, a)
		assertValidationCode(t, err, "heard_about", "validation_required")
	})

	t.Run("unknown question", func(t *testing.T) {
		a := validAnswers(ed)
		a["not_a_question"] = "x"
		_, err := survey.BuildRows(ed, a)
		assertValidationCode(t, err, "not_a_question", "validation_unknown_question")
	})

	t.Run("showWhen asymmetry and not applicable", func(t *testing.T) {
		// Answering hidden equals-gated question fails.
		a := validAnswers(ed)
		a["hiring_challenge"] = "we cannot find seniors"
		_, err := survey.BuildRows(ed, a)
		assertValidationCode(t, err, "hiring_challenge", "validation_not_applicable")

		// Unanswered notEquals gate stays visible (job_satisfaction accepts answer).
		heardKey := byKey(t, ed, "heard_about").Options[0].Key
		minimal := map[string]any{
			"consent":          true,
			"heard_about":      heardKey,
			"job_satisfaction": float64(4),
		}
		if _, err := survey.BuildRows(ed, minimal); err != nil {
			t.Fatalf("expected unanswered notEquals gate to stay visible, got %v", err)
		}

		// Multi-value notEquals hides when matched.
		hideValue := byKey(t, ed, "job_satisfaction").ShowWhen.NotEquals[0]
		hidden := map[string]any{
			"consent":           true,
			"heard_about":       heardKey,
			"employment_status": hideValue,
			"job_satisfaction":  float64(4),
		}
		_, err = survey.BuildRows(ed, hidden)
		assertValidationCode(t, err, "job_satisfaction", "validation_not_applicable")
	})

	t.Run("scale rejects out of range and non-integers", func(t *testing.T) {
		for _, bad := range []any{float64(9), float64(0), float64(3.5), math.NaN(), math.Inf(1), json.Number("3.5"), "4", true} {
			a := validAnswers(ed)
			a["job_satisfaction"] = bad
			_, err := survey.BuildRows(ed, a)
			assertValidationCode(t, err, "job_satisfaction", "validation_out_of_range")
		}

		// Valid integer json.Number is accepted.
		a := validAnswers(ed)
		a["job_satisfaction"] = json.Number("4")
		if _, err := survey.BuildRows(ed, a); err != nil {
			t.Fatalf("expected json.Number(4) to be valid, got %v", err)
		}
	})

	t.Run("write-in rules on single_choice and multi_choice", func(t *testing.T) {
		a := validAnswers(ed)
		a["primary_editor"] = "other"
		a["primary_editor__other"] = "  Helix  "
		built, err := survey.BuildRows(ed, a)
		if err != nil {
			t.Fatalf("valid write-in: %v", err)
		}
		found := false
		for _, r := range built.Rows {
			if r.QuestionKey == "primary_editor" && r.ValueKey == "other" && r.ValueText == "Helix" {
				found = true
			}
		}
		if !found {
			t.Fatalf("expected trimmed Helix write-in row")
		}

		a = validAnswers(ed)
		a["primary_editor"] = "other"
		_, err = survey.BuildRows(ed, a)
		assertValidationCode(t, err, "primary_editor", "validation_other_required")

		a = validAnswers(ed)
		a["primary_editor"] = "vscode"
		a["primary_editor__other"] = "Helix"
		_, err = survey.BuildRows(ed, a)
		assertValidationCode(t, err, "primary_editor", "validation_other_not_selected")

		a = validAnswers(ed)
		a["primary_editor"] = ""
		a["primary_editor__other"] = "Helix"
		_, err = survey.BuildRows(ed, a)
		assertValidationCode(t, err, "primary_editor", "validation_other_not_selected")

		a = validAnswers(ed)
		delete(a, "primary_editor")
		a["primary_editor__other"] = "Helix"
		_, err = survey.BuildRows(ed, a)
		assertValidationCode(t, err, "primary_editor", "validation_other_not_selected")

		a = validAnswers(ed)
		a["primary_editor"] = "other"
		a["primary_editor__other"] = strings.Repeat("x", 201)
		_, err = survey.BuildRows(ed, a)
		assertValidationCode(t, err, "primary_editor", "validation_too_long")

		a = validAnswers(ed)
		a["job_seeking_status"] = "other"
		_, err = survey.BuildRows(ed, a)
		assertValidationCode(t, err, "job_seeking_status", "validation_unknown_option")
	})

	t.Run("multi_choice dupe, maxSelect, minSelect, unknown", func(t *testing.T) {
		a := validAnswers(ed)
		a["languages"] = []any{"javascript", "javascript"}
		_, err := survey.BuildRows(ed, a)
		assertValidationCode(t, err, "languages", "validation_duplicate_option")

		a = validAnswers(ed)
		a["languages"] = []any{"bogus"}
		_, err = survey.BuildRows(ed, a)
		assertValidationCode(t, err, "languages", "validation_unknown_option")

		a = validAnswers(ed)
		prioOpts := byKey(t, ed, "job_priorities").Options
		a["job_priorities"] = []any{prioOpts[0].Key, prioOpts[1].Key, prioOpts[2].Key, prioOpts[3].Key}
		_, err = survey.BuildRows(ed, a)
		assertValidationCode(t, err, "job_priorities", "validation_too_many_options")

		// Synthetic edition with minSelect and required matrix.
		syn := &survey.Edition{
			Edition: "2099",
			Version: "1",
			Status:  "open",
			Sections: []survey.Section{
				{
					Questions: []survey.Question{
						{
							Key:       "pick",
							Type:      "multi_choice",
							MinSelect: 2,
							Options:   []survey.Option{{Key: "a"}, {Key: "b"}, {Key: "c"}},
						},
						{
							Key:      "note",
							Type:     "text",
							Required: true,
						},
						{
							Key:      "grid",
							Type:     "matrix",
							Required: true,
							Rows:     []survey.KeyLabel{{Key: "r1"}, {Key: "r2"}},
							Columns:  []survey.KeyLabel{{Key: "c1"}, {Key: "c2"}},
						},
						{
							Key:  "weird",
							Type: "carrier_pigeon",
						},
					},
				},
			},
		}
		_, err = survey.BuildRows(syn, map[string]any{"pick": []any{"a"}})
		assertValidationCode(t, err, "pick", "validation_too_few_options")

		_, err = survey.BuildRows(syn, map[string]any{"note": "   "})
		assertValidationCode(t, err, "note", "validation_required")

		_, err = survey.BuildRows(syn, map[string]any{"note": strings.Repeat("a", 5001)})
		assertValidationCode(t, err, "note", "validation_too_long")

		// Rune count, not byte length: 5000 2-byte runes fit, 5001 do not.
		if _, err = survey.BuildRows(syn, map[string]any{
			"note": strings.Repeat("ñ", 5000),
			"grid": map[string]any{"r1": "c1", "r2": "c2"},
		}); err != nil {
			t.Fatalf("expected 5000 multibyte runes to pass, got %v", err)
		}
		_, err = survey.BuildRows(syn, map[string]any{"note": strings.Repeat("ñ", 5001)})
		assertValidationCode(t, err, "note", "validation_too_long")

		_, err = survey.BuildRows(syn, map[string]any{"grid": map[string]any{"r1": "c1"}})
		assertValidationCode(t, err, "grid", "validation_incomplete_matrix")

		_, err = survey.BuildRows(syn, map[string]any{"grid": map[string]any{"nope": "c1"}})
		assertValidationCode(t, err, "grid", "validation_unknown_row")

		_, err = survey.BuildRows(syn, map[string]any{"grid": map[string]any{"r1": "nope"}})
		assertValidationCode(t, err, "grid", "validation_unknown_option")

		// Matrix with multiple: true.
		multiMatrix := &survey.Edition{
			Edition: "2099",
			Version: "1",
			Status:  "open",
			Sections: []survey.Section{
				{
					Questions: []survey.Question{
						{
							Key:      "mgrid",
							Type:     "matrix",
							Required: true,
							Multiple: true,
							Rows:     []survey.KeyLabel{{Key: "r1"}, {Key: "r2"}},
							Columns:  []survey.KeyLabel{{Key: "c1"}, {Key: "c2"}},
						},
					},
				},
			},
		}
		if _, err = survey.BuildRows(multiMatrix, map[string]any{"mgrid": map[string]any{"r1": []any{"c1", "c2"}, "r2": []any{"c1"}}}); err != nil {
			t.Fatalf("valid multiple matrix: %v", err)
		}
		_, err = survey.BuildRows(multiMatrix, map[string]any{"mgrid": map[string]any{"r1": []any{"c1"}, "r2": []any{}}})
		assertValidationCode(t, err, "mgrid", "validation_incomplete_matrix")
		_, err = survey.BuildRows(multiMatrix, map[string]any{"mgrid": map[string]any{"r1": "c1", "r2": []any{"c1"}}})
		assertValidationCode(t, err, "mgrid", "validation_invalid_type")
		_, err = survey.BuildRows(multiMatrix, map[string]any{"mgrid": map[string]any{"r1": []any{123}, "r2": []any{"c1"}}})
		assertValidationCode(t, err, "mgrid", "validation_unknown_option")

		_, err = survey.BuildRows(syn, map[string]any{"weird": "coo"})
		assertValidationCode(t, err, "weird", "validation_unsupported_type")
	})

	t.Run("email validation", func(t *testing.T) {
		a := validAnswers(ed)
		a["report_email"] = "not-an-email"
		_, err := survey.BuildRows(ed, a)
		assertValidationCode(t, err, "report_email", "validation_invalid_email")
	})
}
