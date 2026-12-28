"""
Run all SQL migration files in order against the database.
Called once at container startup before the API server starts.
"""
import os
import glob
import psycopg


def run(include_voice: bool = True):
    db_url = os.environ["DATABASE_URL"]
    migrations_dir = os.path.dirname(__file__)

    sql_files = sorted(glob.glob(os.path.join(migrations_dir, "*.sql")))

    with psycopg.connect(db_url) as conn:
        # Serialize startup across API workers.
        conn.execute("SELECT pg_advisory_lock(314004)")
        # Track which migrations have already run
        conn.execute("""
            CREATE TABLE IF NOT EXISTS _migrations (
                filename   TEXT PRIMARY KEY,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        """)
        conn.commit()

        for path in sql_files:
            filename = os.path.basename(path)
            if filename.startswith("003_") and not include_voice:
                continue
            row = conn.execute(
                "SELECT 1 FROM _migrations WHERE filename = %s", (filename,)
            ).fetchone()

            if row:
                print(f"  skip  {filename}")
                continue

            print(f"  apply {filename}")
            with open(path) as f:
                conn.execute(f.read())
            conn.execute(
                "INSERT INTO _migrations (filename) VALUES (%s)", (filename,)
            )
            conn.commit()

    print("Migrations complete.")


if __name__ == "__main__":
    run()
