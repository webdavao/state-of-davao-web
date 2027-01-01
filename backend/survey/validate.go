package survey

import (
	"encoding/json"
	"fmt"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	validation "github.com/pocketbase/ozzo-validation/v4"
)

const (
	// Reserved: a schema must not define an option with this key.
	otherKey = "other"
	// "__" rather than ".", which react-hook-form reads as a nested path.
	otherSuffix = "__other"
	otherMaxLen = 200
	textMaxLen  = 5000
)

var emailPattern = regexp.MustCompile(`^[^@\s]+@[^@\s]+\.[^@\s]+$`)

// AnswerRow is one normalized row destined for the answers collection.
type AnswerRow struct {
	QuestionKey string
	RowKey      string
	ValueKey    string
	ValueText   string
	ValueNumber *float64
}

// BuiltSubmission is the validated output of BuildRows.
// Email is diverted away from Rows so it is never linked to the response.
type BuiltSubmission struct {
	Rows  []AnswerRow
	Email string
}

// IsVisible mirrors frontend/src/lib/answers.ts and the legacy JS hook.
// Asymmetric on an unanswered gate: equals hides, notEquals shows.
func IsVisible(question Question, answers map[string]any) bool {
	when := question.ShowWhen
	if when == nil {
		return true
	}
	value := answers[when.Question]
	if when.HasNotEq {
		return !matchesGate(value, when.NotEquals)
	}
	if when.HasEquals {
		return matchesGate(value, when.Equals)
	}
	return true
}

func matchesGate(value any, targets []string) bool {
	s, ok := value.(string)
	if !ok {
		return false
	}
	return slices.Contains(targets, s)
}

func isBlank(v any) bool {
	if v == nil {
		return true
	}
	s, ok := v.(string)
	return ok && s == ""
}

func isEmptySlice(v any) bool {
	if v == nil {
		return false
	}
	arr, ok := v.([]any)
	return ok && len(arr) == 0
}

func readOtherText(question Question, answers map[string]any, selected bool) (string, error) {
	raw := answers[question.Key+otherSuffix]
	text := ""
	if s, ok := raw.(string); ok {
		text = strings.TrimSpace(s)
	}

	if !selected {
		if text != "" {
			return "", validation.NewError("validation_other_not_selected", `text given without choosing "other"`)
		}
		return "", nil
	}
	if !question.AllowOther {
		return "", validation.NewError("validation_unknown_option", fmt.Sprintf(`unknown option "%s"`, otherKey))
	}
	if text == "" {
		return "", validation.NewError("validation_other_required", `choosing "other" needs a value`)
	}
	if utf8.RuneCountInString(text) > otherMaxLen {
		return "", validation.NewError("validation_too_long", fmt.Sprintf("longer than %d characters", otherMaxLen))
	}
	return text, nil
}

func asWholeNumber(v any) (float64, bool) {
	var f float64
	switch n := v.(type) {
	case float64:
		f = n
	case float32:
		f = float64(n)
	case int:
		f = float64(n)
	case int32:
		f = float64(n)
	case int64:
		f = float64(n)
	case json.Number:
		parsed, err := strconv.ParseFloat(n.String(), 64)
		if err != nil {
			return 0, false
		}
		f = parsed
	default:
		return 0, false
	}
	if math.IsNaN(f) || math.IsInf(f, 0) || math.Trunc(f) != f {
		return 0, false
	}
	return f, true
}

// BuildRows validates answers against edition with zero database access.
// When any field fails validation, it returns validation.Errors with PocketBase
// error codes matching the legacy hook contract.
func BuildRows(edition *Edition, answers map[string]any) (*BuiltSubmission, error) {
	var rows []AnswerRow
	errs := validation.Errors{}
	var email string

	questions := edition.AllQuestions()

	// The write-in text is a sibling entry rather than part of the answer, so a
	// multi-select stays a plain array of option keys.
	known := make(map[string]bool, len(questions)*2)
	for _, q := range questions {
		known[q.Key] = true
		if q.AllowOther {
			known[q.Key+otherSuffix] = true
		}
	}
	for key := range answers {
		if !known[key] {
			errs[key] = validation.NewError("validation_unknown_question", "unknown question")
		}
	}

	for _, question := range questions {
		key := question.Key
		value, exists := answers[key]
		if !exists {
			value = nil
		}

		if !IsVisible(question, answers) {
			if !isBlank(value) {
				errs[key] = validation.NewError("validation_not_applicable", "answered but not applicable")
			}
			continue
		}

		if isBlank(value) || isEmptySlice(value) {
			// By role, not by the required flag: a stray edit to that flag must not
			// be able to let an unconsented response through.
			if question.Role == "consent" {
				errs[key] = validation.NewError("validation_consent_required", "consent is required")
			} else if question.Required {
				errs[key] = validation.NewError("validation_required", "required")
			} else if question.AllowOther {
				if _, err := readOtherText(question, answers, false); err != nil {
					errs[key] = err
				}
			}
			continue
		}

		optionKeys := make(map[string]bool, len(question.Options))
		for _, o := range question.Options {
			optionKeys[o.Key] = true
		}

		switch question.Type {
		case "boolean":
			b, ok := value.(bool)
			if !ok {
				errs[key] = validation.NewError("validation_invalid_type", "expected a boolean")
				continue
			}
			if question.Role == "consent" && !b {
				errs[key] = validation.NewError("validation_consent_required", "consent is required")
				continue
			}
			vk := "false"
			if b {
				vk = "true"
			}
			rows = append(rows, AnswerRow{QuestionKey: key, ValueKey: vk})

		case "single_choice":
			s, ok := value.(string)
			if !ok {
				errs[key] = validation.NewError("validation_invalid_type", "expected a single option key")
				continue
			}
			choseOther := s == otherKey
			if !choseOther && !optionKeys[s] {
				errs[key] = validation.NewError("validation_unknown_option", fmt.Sprintf(`unknown option "%s"`, s))
				continue
			}
			otherText, err := readOtherText(question, answers, choseOther)
			if err != nil {
				errs[key] = err
				continue
			}
			if choseOther {
				rows = append(rows, AnswerRow{QuestionKey: key, ValueKey: otherKey, ValueText: otherText})
			} else {
				rows = append(rows, AnswerRow{QuestionKey: key, ValueKey: s})
			}

		case "multi_choice":
			arr, ok := value.([]any)
			if !ok {
				errs[key] = validation.NewError("validation_invalid_type", "expected an array of option keys")
				continue
			}
			choseOther := false
			var unknown []string
			seen := make(map[string]bool, len(arr))
			dupe := false
			selected := make([]string, 0, len(arr))
			for _, item := range arr {
				s, isStr := item.(string)
				if !isStr {
					unknown = append(unknown, fmt.Sprint(item))
					continue
				}
				if s == otherKey {
					choseOther = true
				} else if !optionKeys[s] {
					unknown = append(unknown, s)
					continue
				}
				if seen[s] {
					dupe = true
				}
				seen[s] = true
				selected = append(selected, s)
			}
			if len(unknown) > 0 {
				errs[key] = validation.NewError("validation_unknown_option", fmt.Sprintf("unknown option(s): %s", strings.Join(unknown, ", ")))
				continue
			}
			if dupe {
				errs[key] = validation.NewError("validation_duplicate_option", "duplicate options")
				continue
			}
			if question.MaxSelect > 0 && len(selected) > question.MaxSelect {
				errs[key] = validation.NewError("validation_too_many_options", fmt.Sprintf("select at most %d", question.MaxSelect))
				continue
			}
			// Only once answered: the question itself stays skippable.
			if question.MinSelect > 0 && len(selected) < question.MinSelect {
				errs[key] = validation.NewError("validation_too_few_options", fmt.Sprintf("select at least %d", question.MinSelect))
				continue
			}
			otherText, err := readOtherText(question, answers, choseOther)
			if err != nil {
				errs[key] = err
				continue
			}
			for _, s := range selected {
				if s == otherKey {
					rows = append(rows, AnswerRow{QuestionKey: key, ValueKey: otherKey, ValueText: otherText})
				} else {
					rows = append(rows, AnswerRow{QuestionKey: key, ValueKey: s})
				}
			}

		case "scale":
			if question.Scale == nil {
				errs[key] = validation.NewError("validation_out_of_range", "scale bounds are not configured")
				continue
			}
			n, ok := asWholeNumber(value)
			if !ok || n < float64(question.Scale.Min) || n > float64(question.Scale.Max) {
				errs[key] = validation.NewError("validation_out_of_range", fmt.Sprintf("expected a whole number between %d and %d", question.Scale.Min, question.Scale.Max))
				continue
			}
			num := n
			rows = append(rows, AnswerRow{QuestionKey: key, ValueNumber: &num})

		case "text", "long_text":
			s, ok := value.(string)
			if !ok {
				errs[key] = validation.NewError("validation_invalid_type", "expected text")
				continue
			}
			text := strings.TrimSpace(s)
			if text == "" {
				if question.Required {
					errs[key] = validation.NewError("validation_required", "required")
				}
				continue
			}
			if utf8.RuneCountInString(text) > textMaxLen {
				errs[key] = validation.NewError("validation_too_long", fmt.Sprintf("longer than %d characters", textMaxLen))
				continue
			}
			rows = append(rows, AnswerRow{QuestionKey: key, ValueText: text})

		case "matrix":
			obj, ok := value.(map[string]any)
			if !ok {
				errs[key] = validation.NewError("validation_invalid_type", "expected an object of row key -> column key")
				continue
			}
			rowKeys := make(map[string]bool, len(question.Rows))
			for _, r := range question.Rows {
				rowKeys[r.Key] = true
			}
			colKeys := make(map[string]bool, len(question.Columns))
			for _, c := range question.Columns {
				colKeys[c.Key] = true
			}

			var bad error
			for rowKey, picked := range obj {
				if !rowKeys[rowKey] {
					bad = validation.NewError("validation_unknown_row", fmt.Sprintf(`unknown row "%s"`, rowKey))
					break
				}
				var picks []any
				if question.Multiple {
					arr, isArr := picked.([]any)
					if !isArr {
						bad = validation.NewError("validation_invalid_type", fmt.Sprintf(`row "%s" expects an array of column keys`, rowKey))
						break
					}
					picks = arr
				} else {
					picks = []any{picked}
				}
				for _, col := range picks {
					colKey, isStr := col.(string)
					if !isStr || !colKeys[colKey] {
						bad = validation.NewError("validation_unknown_option", fmt.Sprintf(`unknown column "%v" for row "%s"`, col, rowKey))
						break
					}
					rows = append(rows, AnswerRow{
						QuestionKey: key,
						RowKey:      rowKey,
						ValueKey:    colKey,
					})
				}
				if bad != nil {
					break
				}
			}
			if bad != nil {
				errs[key] = bad
				continue
			}
			if question.Required {
				var missing []string
				for _, r := range question.Rows {
					if isBlank(obj[r.Key]) || isEmptySlice(obj[r.Key]) {
						missing = append(missing, r.Key)
					}
				}
				if len(missing) > 0 {
					errs[key] = validation.NewError("validation_incomplete_matrix", fmt.Sprintf("missing row(s): %s", strings.Join(missing, ", ")))
				}
			}

		case "email":
			s, ok := value.(string)
			if !ok || !emailPattern.MatchString(strings.TrimSpace(s)) {
				errs[key] = validation.NewError("validation_invalid_email", "expected a valid email address")
				continue
			}
			address := strings.ToLower(strings.TrimSpace(s))
			// Diverted away from the response entirely; see SubmitResponse.
			if question.Role == "report_email" {
				email = address
			} else {
				rows = append(rows, AnswerRow{QuestionKey: key, ValueText: address})
			}

		default:
			errs[key] = validation.NewError("validation_unsupported_type", fmt.Sprintf(`unsupported question type "%s"`, question.Type))
		}
	}

	if len(errs) > 0 {
		return nil, errs
	}
	return &BuiltSubmission{Rows: rows, Email: email}, nil
}
