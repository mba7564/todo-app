#!/usr/bin/env sh
set -e

python -m app.db.migrate
exec gunicorn --bind 0.0.0.0:${PORT:-8000} --workers 2 --threads 4 --timeout 60 'app.main:create_app()'
