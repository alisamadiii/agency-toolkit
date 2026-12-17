#!/bin/sh
set -e
case "${ROLE:-web}" in
  worker)
    echo "[entrypoint] running database migrations..."
    node_modules/.bin/drizzle-kit migrate
    echo "[entrypoint] starting worker"
    exec node_modules/.bin/tsx src/worker/index.ts
    ;;
  web)
    echo "[entrypoint] starting web"
    exec node server.js
    ;;
  *)
    echo "[entrypoint] ROLE must be web or worker" >&2
    exit 1
    ;;
esac
