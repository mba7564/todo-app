# Today To-Do (Flask + SQLite + Vanilla JS)

Modern Today-style to-do app with session auth, REST API, dashboard analytics, filters/search/sort, reminders, and Dockerized deployment.

## Run with Docker

```bash
docker compose up --build
```

Open: `http://localhost:8080`

## Services

- `web`: Flask + Gunicorn
- `nginx`: reverse proxy

SQLite persists in named volume: `sqlite_data` mounted to `/data`.

## API

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/tasks?scope=today|week|all|completed&q=&sort=due_asc|due_desc|priority|created_desc|title`
- `POST /api/tasks`
- `PUT /api/tasks/<id>`
- `DELETE /api/tasks/<id>`

## Project Structure

- `app/main.py`: Flask app factory
- `app/api/`: auth + task endpoints
- `app/db/`: sqlite connection, schema, migration runner
- `app/static/`: CSS/JS frontend
- `app/templates/index.html`: main UI
- `deploy/nginx/default.conf`: nginx reverse proxy
- `scripts/start.sh`: startup migration + gunicorn
