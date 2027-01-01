package survey

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"

	validation "github.com/pocketbase/ozzo-validation/v4"
	"github.com/pocketbase/pocketbase/core"
)

const (
	maxSourceLen = 32
	maxEmailLen  = 254
)

var notifyEditionPattern = regexp.MustCompile(`^20\d{2}$`)

// RegisterRoutes mounts the public survey API endpoints on se.Router.
// All collections remain superuser-only over REST; POST /api/survey/submit is
// the sole public write path.
func RegisterRoutes(se *core.ServeEvent, store *Store) {
	se.Router.GET("/api/survey/editions", func(e *core.RequestEvent) error {
		editions, err := store.ListEditions()
		if err != nil {
			return e.InternalServerError("Failed to list editions.", err)
		}
		return e.JSON(http.StatusOK, map[string]any{"editions": editions})
	})

	se.Router.GET("/api/survey/schema/{edition}", func(e *core.RequestEvent) error {
		code := e.Request.PathValue("edition")
		_, raw, err := store.LoadEdition(code)
		if err != nil {
			if errors.Is(err, ErrEditionNotFound) {
				return e.NotFoundError("Unknown edition.", nil)
			}
			return e.InternalServerError("Failed to load edition.", err)
		}
		return e.Blob(http.StatusOK, "application/json; charset=utf-8", raw)
	})

	se.Router.POST("/api/survey/submit", func(e *core.RequestEvent) error {
		var body map[string]any
		if err := e.BindBody(&body); err != nil {
			return e.BadRequestError("Invalid request body.", nil)
		}

		// Checked first, so a rejection says nothing about the edition.
		// See frontend/src/components/survey/honeypot.tsx.
		if isHoneypotFilled(body["hp"]) {
			e.App.Logger().Warn("rejected a submission that filled the honeypot")
			return e.BadRequestError("The submission could not be accepted.", nil)
		}

		editionCode, _ := body["edition"].(string)
		edition, _, err := store.LoadEdition(editionCode)
		if err != nil {
			if errors.Is(err, ErrEditionNotFound) {
				return e.NotFoundError("Unknown edition.", nil)
			}
			return e.InternalServerError("Failed to load edition.", err)
		}
		if edition.Status != "open" {
			return e.BadRequestError(fmt.Sprintf("The %s survey is not accepting responses.", edition.Edition), nil)
		}

		answers, ok := body["answers"].(map[string]any)
		if !ok || answers == nil {
			return e.BadRequestError(`Expected an "answers" object.`, nil)
		}

		built, err := BuildRows(edition, answers)
		if err != nil {
			var vErrs validation.Errors
			if errors.As(err, &vErrs) {
				return e.BadRequestError("The submission did not validate.", vErrs)
			}
			return e.BadRequestError("The submission did not validate.", nil)
		}

		source := "web"
		if rawSource, ok := body["source"].(string); ok {
			source = truncateRunes(rawSource, maxSourceLen)
		}

		id, err := SubmitResponse(e.App, edition, edition.Raw, built, source)
		if err != nil {
			return e.InternalServerError("Failed to store submission.", err)
		}

		return e.JSON(http.StatusOK, map[string]any{
			"id":      id,
			"edition": edition.Edition,
			"answers": len(built.Rows),
		})
	})

	se.Router.POST("/api/survey/notify", func(e *core.RequestEvent) error {
		var body map[string]any
		if err := e.BindBody(&body); err != nil {
			return e.BadRequestError("Invalid request body.", nil)
		}

		// Checked first, matching POST /api/survey/submit.
		if isHoneypotFilled(body["hp"]) {
			e.App.Logger().Warn("rejected a notification signup that filled the honeypot")
			return e.BadRequestError("The signup could not be accepted.", nil)
		}

		edition, _ := body["edition"].(string)
		edition = strings.TrimSpace(edition)
		email, _ := body["email"].(string)
		email = strings.TrimSpace(email)

		if vErrs := validateNotifySignup(edition, email); len(vErrs) > 0 {
			return e.BadRequestError("The signup did not validate.", vErrs)
		}

		if err := addSubscriber(e.App, edition, email); err != nil {
			return e.InternalServerError("Failed to record notification signup.", err)
		}

		return e.JSON(http.StatusOK, map[string]any{
			"ok":      true,
			"edition": edition,
		})
	})
}

func validateNotifySignup(edition, email string) validation.Errors {
	errs := validation.Errors{}
	if !notifyEditionPattern.MatchString(edition) {
		errs["edition"] = validation.NewError("validation_invalid_edition", "expected a four-digit edition year such as 2027")
	}
	if email == "" || len(email) > maxEmailLen || !emailPattern.MatchString(email) {
		errs["email"] = validation.NewError("validation_invalid_email", "expected a valid email address")
	}
	return errs
}

// NewReadOnlyHandler returns a plain net/http handler serving GET
// /api/survey/editions and /api/survey/schema/{edition} without PocketBase.
// It is used by `sodw prerender` to satisfy in-process SSR fetch() calls.
func NewReadOnlyHandler(store *Store) http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/survey/editions", func(w http.ResponseWriter, _ *http.Request) {
		editions, err := store.ListEditions()
		if err != nil {
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": http.StatusInternalServerError, "message": "Failed to list editions.", "data": map[string]any{}})
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(map[string]any{"editions": editions})
	})

	mux.HandleFunc("GET /api/survey/schema/{edition}", func(w http.ResponseWriter, r *http.Request) {
		_, raw, err := store.LoadEdition(r.PathValue("edition"))
		if err != nil {
			status := http.StatusInternalServerError
			msg := "Failed to load edition."
			if errors.Is(err, ErrEditionNotFound) {
				status = http.StatusNotFound
				msg = "Unknown edition."
			}
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.WriteHeader(status)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": status, "message": msg, "data": map[string]any{}})
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(raw)
	})

	return mux
}

func isHoneypotFilled(v any) bool {
	if v == nil {
		return false
	}
	switch hp := v.(type) {
	case string:
		return strings.TrimSpace(hp) != ""
	case bool:
		return hp
	case float64:
		return hp != 0
	default:
		return strings.TrimSpace(fmt.Sprint(hp)) != ""
	}
}

func truncateRunes(s string, max int) string {
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	return string(runes[:max])
}
