# The whole application: a single Go binary (PocketBase + PBSSR) serving the
# API, server-rendered routes, and embedded client assets from one origin.
#
#   docker build -f backend/Dockerfile -t sodw .
#   docker run -p 8090:8090 -v sodw_data:/pb/pb_data sodw
#
# Build context is the repository root, because the image builds the frontend
# itself and embeds frontend/dist into /pb/sodw.

ARG NODE_VERSION=24
ARG GO_VERSION=1.27
ARG ALPINE_VERSION=3.22

FROM node:${NODE_VERSION}-alpine AS frontend
WORKDIR /app

# Build-time frontend variables preserved by .railway/railway.ts.
ARG VITE_BADGE_CLAIM_URL
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_APP_ID
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_MEASUREMENT_ID
ARG VITE_FIREBASE_MESSAGING_SENDER_ID
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_STORAGE_BUCKET
ARG VITE_POCKETBASE_URL
ARG VITE_SURVEY_EDITION

# Dependencies first, so a source-only change reuses the install layer.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM --platform=$BUILDPLATFORM golang:${GO_VERSION}-alpine AS backend
ARG TARGETOS
ARG TARGETARCH
WORKDIR /src

COPY go.mod go.sum ./
RUN go mod download

COPY dist.go editions.go ./
COPY cmd/ ./cmd/
COPY backend/ ./backend/
COPY editions/ ./editions/
COPY --from=frontend /app/dist ./frontend/dist

RUN CGO_ENABLED=0 GOOS=${TARGETOS:-linux} GOARCH=${TARGETARCH:-amd64} \
    go build -tags timetzdata -trimpath -ldflags='-s -w' -o /out/sodw ./cmd/sodw

FROM alpine:${ALPINE_VERSION}
RUN apk add --no-cache ca-certificates tzdata wget su-exec \
    && adduser -D -H -u 10001 pocketbase
WORKDIR /pb

COPY --from=backend /out/sodw /pb/sodw

# Collection definitions, applied automatically on first boot.
COPY backend/pb_migrations /pb/pb_migrations
# The questions themselves. Deliberately files, not database rows — see README.
COPY backend/schema /pb/schema

# pb_data is the only writable path; everything else stays owned by root so a
# compromised runtime cannot rewrite the binary, migrations, or schemas.
RUN mkdir -p /pb/pb_data && chown pocketbase:pocketbase /pb/pb_data
COPY backend/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

# VOLUME /pb/pb_data

EXPOSE 8090

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O- http://127.0.0.1:8090/api/health || exit 1

# The entrypoint script chowns /pb/pb_data (needed when an external volume mount
# replaces the build-time directory with a root-owned one) then drops to the
# pocketbase user before exec.
ENTRYPOINT ["/entrypoint.sh"]

CMD ["serve", "--http=0.0.0.0:8090", "--migrations-dir=/pb/pb_migrations", "--schema-dir=/pb/schema"]
