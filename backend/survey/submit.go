package survey

import (
	"fmt"
	"strings"

	"github.com/pocketbase/dbx"
	"github.com/pocketbase/pocketbase/core"
)

func findSnapshot(app core.App, code, hash string) (*core.Record, error) {
	record, err := app.FindFirstRecordByFilter(
		"schema_snapshots",
		"edition = {:edition} && hash = {:hash}",
		dbx.Params{"edition": code, "hash": hash},
	)
	if err != nil {
		return nil, err
	}
	return record, nil
}

// ensureSnapshot writes the snapshot before the response transaction: a lost
// race on the unique index is recoverable, a lost response is not.
func ensureSnapshot(app core.App, edition *Edition, revision Revision) error {
	if _, err := findSnapshot(app, edition.Edition, revision.Hash); err == nil {
		return nil
	}

	col, err := app.FindCollectionByNameOrId("schema_snapshots")
	if err != nil {
		return fmt.Errorf("find schema_snapshots collection: %w", err)
	}
	record := core.NewRecord(col)
	record.Set("edition", edition.Edition)
	record.Set("version", edition.Version)
	record.Set("hash", revision.Hash)
	record.Set("schema", revision.JSON)
	if err := app.Save(record); err != nil {
		// Lost a race on the unique index; the row existing is all that matters.
		if _, findErr := findSnapshot(app, edition.Edition, revision.Hash); findErr != nil {
			return err
		}
	}
	return nil
}

// SubmitResponse snapshots the instrument revision, writes the response and
// its answers atomically, and records any report_email subscriber outside the
// response transaction so subscribers cannot be linked back by timestamp.
func SubmitResponse(app core.App, edition *Edition, rawDoc map[string]any, built *BuiltSubmission, source string) (string, error) {
	revision, err := RevisionOf(rawDoc)
	if err != nil {
		return "", fmt.Errorf("compute schema revision: %w", err)
	}
	if err := ensureSnapshot(app, edition, revision); err != nil {
		return "", fmt.Errorf("ensure schema snapshot: %w", err)
	}

	var responseID string
	err = app.RunInTransaction(func(tx core.App) error {
		responsesCol, err := tx.FindCollectionByNameOrId("responses")
		if err != nil {
			return fmt.Errorf("find responses collection: %w", err)
		}
		response := core.NewRecord(responsesCol)
		response.Set("edition", edition.Edition)
		response.Set("schema_version", edition.Version)
		response.Set("schema_hash", revision.Hash)
		response.Set("source", source)
		if err := tx.Save(response); err != nil {
			return err
		}
		responseID = response.Id

		answersCol, err := tx.FindCollectionByNameOrId("answers")
		if err != nil {
			return fmt.Errorf("find answers collection: %w", err)
		}
		for _, row := range built.Rows {
			answer := core.NewRecord(answersCol)
			answer.Set("response", response.Id)
			answer.Set("edition", edition.Edition)
			answer.Set("question_key", row.QuestionKey)
			answer.Set("row_key", row.RowKey)
			answer.Set("value_key", row.ValueKey)
			answer.Set("value_text", row.ValueText)
			if row.ValueNumber != nil {
				answer.Set("value_number", *row.ValueNumber)
			}
			if err := tx.Save(answer); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return "", err
	}

	if built.Email != "" {
		if err := addSubscriber(app, edition.Edition, built.Email); err != nil {
			// The response is already stored, so the address is dropped rather than
			// failing the submit. Logged without it: the request log is readable.
			app.Logger().Error("failed to record a report subscriber", "edition", edition.Edition)
		}
	}

	return responseID, nil
}

// addSubscriber runs after the response transaction closes and stores no
// timestamp: as a pair, timestamps land milliseconds apart and a nearest-match
// join re-identifies every subscriber.
func addSubscriber(app core.App, code, email string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	if _, err := app.FindFirstRecordByFilter(
		"report_subscribers",
		"email = {:email} && edition = {:edition}",
		dbx.Params{"email": email, "edition": code},
	); err == nil {
		return nil
	}

	col, err := app.FindCollectionByNameOrId("report_subscribers")
	if err != nil {
		return err
	}
	subscriber := core.NewRecord(col)
	subscriber.Set("email", email)
	subscriber.Set("edition", code)
	return app.Save(subscriber)
}
