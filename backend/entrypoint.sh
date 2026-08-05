#!/bin/sh
# Fix ownership of the volume mount before dropping to the runtime user.
# /pb/pb_data is created & chown'd at build time, but an external volume mount
# replaces it with a root-owned directory, so PocketBase (running as uid 10001)
# can't open its database.
chown pocketbase:pocketbase /pb/pb_data
exec su-exec pocketbase /pb/pocketbase "$@"
