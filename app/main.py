from flask import Flask, jsonify, render_template
from flask_cors import CORS
from dotenv import load_dotenv

from app.config import Config
from app.db.database import close_db
from app.db.migrate import run_migration
from app.api.auth import auth_bp, login as auth_login, register as auth_register
from app.api.tasks import tasks_bp


def create_app():
    load_dotenv()
    app = Flask(__name__, static_folder="static", template_folder="templates")
    app.config.from_object(Config)

    CORS(app, supports_credentials=True)

    run_migration(app.config["DATABASE_PATH"])

    app.register_blueprint(auth_bp)
    app.register_blueprint(tasks_bp)
    app.teardown_appcontext(close_db)

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.get("/login")
    def login_page():
        return render_template("index.html")

    @app.get("/register")
    def register_page():
        return render_template("index.html")

    @app.post("/login")
    def login():
        return auth_login()

    @app.post("/register")
    def register():
        return auth_register()

    @app.get("/health")
    def health():
        return jsonify({"status": "ok"})

    return app


if __name__ == "__main__":
    app = create_app()
    app.run(host="0.0.0.0", port=8000, debug=True)
