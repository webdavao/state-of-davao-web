package sodw

import (
	"embed"
	"io/fs"
)

//go:embed all:report
var embeddedReports embed.FS

// ProductionReports returns the embedded reports archive rooted at report/.
func ProductionReports() (fs.FS, error) {
	return fs.Sub(embeddedReports, "report")
}
