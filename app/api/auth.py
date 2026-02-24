from flask import Blueprint, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from app.db.database import get_db

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def _normalize_username(value: str):
    return (value or "").strip().lower()


@auth_bp.post("/register")
def register():
    payload = request.get_json(silent=True) or {}
    username = _normalize_username(payload.get("username"))
    password = payload.get("password") or ""

    if len(username) < 3 or len(username) > 40:
        return jsonify({"error": "username must be 3-40 characters"}), 400
    if len(password) < 6 or len(password) > 200:
        return jsonify({"error": "password must be 6-200 characters"}), 400

    db = get_db()
    try:
        cursor = db.execute(
            "INSERT INTO users (username, password_hash) VALUES (?, ?)",
            (username, generate_password_hash(password)),
        )
        db.commit()
        user_id = cursor.lastrowid
    except Exception:
        return jsonify({"error": "username already exists"}), 409

    session["user_id"] = user_id
    session["username"] = username
    return jsonify({"id": user_id, "username": username}), 201


@auth_bp.post("/login")
def login():
    payload = request.get_json(silent=True) or {}
    username = _normalize_username(payload.get("username"))
    password = payload.get("password") or ""

    db = get_db()
    row = db.execute("SELECT id, username, password_hash FROM users WHERE username = ?", (username,)).fetchone()
    if not row or not check_password_hash(row["password_hash"], password):
        return jsonify({"error": "invalid credentials"}), 401

    session["user_id"] = row["id"]
    session["username"] = row["username"]
    return jsonify({"id": row["id"], "username": row["username"]})


@auth_bp.post("/logout")
def logout():
    session.clear()
    return jsonify({"ok": True})


@auth_bp.get("/me")
def me():
    user_id = session.get("user_id")
    if not user_id:
        return jsonify({"authenticated": False}), 401
    return jsonify({"authenticated": True, "id": user_id, "username": session.get("username")})
