package sodw

import (
	"embed"
	"fmt"
	"io/fs"

	"github.com/nedpals/pbssr"
)

//go:embed all:frontend/dist
var embeddedDist embed.FS

// ProductionDist returns the embedded frontend build rooted at frontend/dist,
// failing if the PBSSR SSR manifest is missing.
func ProductionDist() (fs.FS, error) {
	if _, err := fs.Stat(embeddedDist, "frontend/dist/"+pbssr.SSRManifestPath); err != nil {
		return nil, fmt.Errorf("missing embedded PBSSR build (%s): run frontend build before compiling production binary: %w", pbssr.SSRManifestPath, err)
	}
	return fs.Sub(embeddedDist, "frontend/dist")
}
