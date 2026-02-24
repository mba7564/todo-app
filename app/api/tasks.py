import json
from datetime import date, datetime, timedelta
from functools import wraps

from flask import Blueprint, jsonify, request, session

from app.db.database import get_db
from app.utils.validation import validate_task_payload

tasks_bp = Blueprint("tasks", __name__, url_prefix="/api/tasks")

VALID_SORTS = {
    "due_asc": "due_date IS NULL, due_date ASC",
    "due_desc": "due_date DESC",
    "priority": "CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC",
    "created_desc": "created_at DESC",
    "title": "title COLLATE NOCASE ASC",
}


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not session.get("user_id"):
            return jsonify({"error": "authentication required"}), 401
        return fn(*args, **kwargs)

    return wrapper


def _row_to_task(row):
    tags_raw = row["tags"] or "[]"
    try:
        tags = json.loads(tags_raw)
    except json.JSONDecodeError:
        tags = []

    return {
        "id": row["id"],
        "title": row["title"],
        "notes": row["notes"] or "",
        "due_date": row["due_date"],
        "priority": row["priority"],
        "tags": tags,
        "estimated_time": row["estimated_time"] or 0,
        "status": row["status"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _build_scope_clause(scope: str):
    today = date.today()
    if scope == "today":
        return " AND due_date = ?", [today.isoformat()]
    if scope == "week":
        end = today + timedelta(days=6)
        return " AND due_date BETWEEN ? AND ?", [today.isoformat(), end.isoformat()]
    if scope == "completed":
        return " AND status = 'done'", []
    return "", []


@tasks_bp.get("")
@login_required
def list_tasks():
    user_id = session["user_id"]
    scope = (request.args.get("scope") or "all").lower()
    query = (request.args.get("q") or "").strip()
    sort = (request.args.get("sort") or "due_asc").lower()
    status = (request.args.get("status") or "").lower()

    order_by = VALID_SORTS.get(sort, VALID_SORTS["due_asc"])
    where = "WHERE user_id = ?"
    params = [user_id]

    scope_clause, scope_params = _build_scope_clause(scope)
    where += scope_clause
    params.extend(scope_params)

    if status in {"todo", "in-progress", "done"}:
        where += " AND status = ?"
        params.append(status)

    if query:
        where += " AND (title LIKE ? OR notes LIKE ? OR tags LIKE ?)"
        like = f"%{query}%"
        params.extend([like, like, like])

    db = get_db()
    rows = db.execute(
        f"SELECT * FROM tasks {where} ORDER BY {order_by}, id DESC",
        params,
    ).fetchall()

    tasks = [_row_to_task(r) for r in rows]
    return jsonify({"items": tasks, "count": len(tasks)})


@tasks_bp.post("")
@login_required
def create_task():
    payload = request.get_json(silent=True) or {}
    errors = validate_task_payload(payload)
    if errors:
        return jsonify({"errors": errors}), 400

    tags = payload.get("tags") or []
    if isinstance(tags, str):
        tags = [t.strip() for t in tags.split(",") if t.strip()]

    db = get_db()
    cursor = db.execute(
        """
        INSERT INTO tasks (user_id, title, notes, due_date, priority, tags, estimated_time, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            session["user_id"],
            payload.get("title", "").strip(),
            (payload.get("notes") or "").strip(),
            payload.get("due_date") or None,
            payload.get("priority") or "medium",
            json.dumps(tags),
            int(payload.get("estimated_time") or 0),
            payload.get("status") or "todo",
        ),
    )
    db.commit()

    row = db.execute("SELECT * FROM tasks WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return jsonify(_row_to_task(row)), 201


@tasks_bp.put("/<int:task_id>")
@login_required
def update_task(task_id: int):
    payload = request.get_json(silent=True) or {}
    errors = validate_task_payload(payload, partial=True)
    if errors:
        return jsonify({"errors": errors}), 400

    db = get_db()
    existing = db.execute(
        "SELECT * FROM tasks WHERE id = ? AND user_id = ?",
        (task_id, session["user_id"]),
    ).fetchone()
    if not existing:
        return jsonify({"error": "task not found"}), 404

    fields = []
    params = []
    for key in ["title", "notes", "due_date", "priority", "estimated_time", "status"]:
        if key in payload:
            fields.append(f"{key} = ?")
            value = payload[key]
            if key in {"title", "notes"}:
                value = (value or "").strip()
            if key == "estimated_time":
                value = int(value or 0)
            if key == "due_date":
                value = value or None
            params.append(value)

    if "tags" in payload:
        tags = payload.get("tags") or []
        if isinstance(tags, str):
            tags = [t.strip() for t in tags.split(",") if t.strip()]
        fields.append("tags = ?")
        params.append(json.dumps(tags))

    if not fields:
        return jsonify(_row_to_task(existing))

    fields.append("updated_at = ?")
    params.append(datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S"))
    params.extend([task_id, session["user_id"]])

    db.execute(
        f"UPDATE tasks SET {', '.join(fields)} WHERE id = ? AND user_id = ?",
        params,
    )
    db.commit()

    row = db.execute(
        "SELECT * FROM tasks WHERE id = ? AND user_id = ?",
        (task_id, session["user_id"]),
    ).fetchone()
    return jsonify(_row_to_task(row))


@tasks_bp.delete("/<int:task_id>")
@login_required
def delete_task(task_id: int):
    db = get_db()
    cursor = db.execute(
        "DELETE FROM tasks WHERE id = ? AND user_id = ?",
        (task_id, session["user_id"]),
    )
    db.commit()

    if cursor.rowcount == 0:
        return jsonify({"error": "task not found"}), 404
    return jsonify({"ok": True})
