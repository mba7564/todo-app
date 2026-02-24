import os
import sqlite3
from pathlib import Path


def run_migration(database_path: str):
    Path(os.path.dirname(database_path) or ".").mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(database_path)
    try:
        schema_path = Path(__file__).with_name("schema.sql")
        with schema_path.open("r", encoding="utf-8") as f:
            conn.executescript(f.read())
        conn.commit()
    finally:
        conn.close()


if __name__ == "__main__":
    db_path = os.getenv("DATABASE_PATH", os.path.join(os.getcwd(), "todo.db"))
    run_migration(db_path)
    print(f"Database ready at {db_path}")
