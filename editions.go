package sodw

import (
	"embed"
	"io/fs"
)

//go:embed all:editions
var embeddedEditions embed.FS

// ProductionEditions returns the embedded published editions archive rooted at
// editions/.
func ProductionEditions() (fs.FS, error) {
	return fs.Sub(embeddedEditions, "editions")
}
