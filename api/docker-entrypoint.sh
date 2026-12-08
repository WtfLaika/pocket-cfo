#!/bin/sh
set -eu

# Apply pending migrations before serving traffic. Disable with RUN_MIGRATIONS=false
# when migrations run as a separate release step.
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  node_modules/.bin/prisma migrate deploy
fi

exec "$@"
