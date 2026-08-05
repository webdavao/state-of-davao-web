# PocketBase backend for the State of Davao Web survey.
#
#   docker build -t sodw-backend backend/
#   docker run -p 8090:8090 -v sodw_data:/pb/pb_data sodw-backend
#
# Build context is backend/ — everything the image needs lives here.

ARG PB_VERSION=0.39.10
ARG ALPINE_VERSION=3.22

FROM alpine:${ALPINE_VERSION} AS fetch
ARG PB_VERSION
# Set automatically by buildx; defaulted so a plain `docker build` still works.
ARG TARGETARCH=amd64
RUN apk add --no-cache ca-certificates unzip wget
WORKDIR /tmp/pb
RUN set -eux; \
    case "${TARGETARCH}" in \
      amd64) PB_ARCH=amd64 ;; \
      arm64) PB_ARCH=arm64 ;; \
      arm)   PB_ARCH=armv7 ;; \
      *) echo "unsupported architecture: ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    wget -q -O pb.zip \
      "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${PB_ARCH}.zip"; \
    unzip -q pb.zip pocketbase; \
    chmod +x pocketbase

FROM alpine:${ALPINE_VERSION}
RUN apk add --no-cache ca-certificates tzdata wget \
    && adduser -D -H -u 10001 pocketbase
WORKDIR /pb

COPY --from=fetch /tmp/pb/pocketbase /pb/pocketbase

# Collection definitions, applied automatically on first boot.
COPY pb_migrations /pb/pb_migrations
# Custom API: schema serving, validation, submission.
COPY pb_hooks /pb/pb_hooks
# The questions themselves. Deliberately files, not database rows — see README.
COPY schema /pb/schema

# pb_data is the only writable path; everything else stays owned by root so a
# compromised runtime cannot rewrite hooks or migrations.
RUN mkdir -p /pb/pb_data && chown pocketbase:pocketbase /pb/pb_data
VOLUME /pb/pb_data

USER pocketbase
EXPOSE 8090

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O- http://127.0.0.1:8090/api/health || exit 1

ENTRYPOINT ["/pb/pocketbase"]
# --automigrate=0: collections are owned by the files in pb_migrations, which
# are baked into the image and not writable at runtime. Without this, editing a
# collection in the Dashboard would try to write a new migration file into that
# read-only directory and fail. Change schema in git, not in the Dashboard.
CMD ["serve", "--http=0.0.0.0:8090", "--automigrate=0"]
