package sodw

import (
	"embed"
	"io/fs"
)

//go:embed all:reports
var embeddedReports embed.FS

// ProductionReports returns the embedded reports archive rooted at reports/.
func ProductionReports() (fs.FS, error) {
	return fs.Sub(embeddedReports, "reports")
}
