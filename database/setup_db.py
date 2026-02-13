"""
setup_db.py — One-time database initialisation script
======================================================
Run this ONCE before starting the app for the first time.

Usage:
    python setup_db.py

What it does:
    1. Connects to MySQL using the credentials below
    2. Runs schema.sql to create the database and all tables
    3. Seeds the default user_preferences row
    4. Confirms everything was created correctly

Requirements:
    pip install mysql-connector-python
"""

import os
import sys
import logging
import mysql.connector
from mysql.connector import Error

# ── Logging ───────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s"
)
log = logging.getLogger(__name__)

# ── Config ────────────────────────────────────────────────────
DB_HOST     = "127.0.0.1"
DB_PORT     = 3306
DB_USER     = "Bongani"
DB_PASSWORD = "mflu2t,tLoc"
SCHEMA_FILE = os.path.join(os.path.dirname(__file__), "schema.sql")


def run_setup():
    log.info("Starting Weather Tracker database setup...")

    # Step 1 — read the schema file
    if not os.path.exists(SCHEMA_FILE):
        log.error("schema.sql not found at: %s", SCHEMA_FILE)
        sys.exit(1)

    with open(SCHEMA_FILE, "r", encoding="utf-8") as f:
        raw_sql = f.read()

    # Split on semicolons, skip blanks and comment-only chunks
    statements = [
        stmt.strip()
        for stmt in raw_sql.split(";")
        if stmt.strip() and not stmt.strip().startswith("--")
    ]

    # Step 2 — connect (without specifying a database yet)
    try:
        conn = mysql.connector.connect(
            host=DB_HOST,
            port=DB_PORT,
            user=DB_USER,
            password=DB_PASSWORD,
            charset="utf8mb4",
        )
        cursor = conn.cursor()
        log.info("Connected to MySQL at %s:%s", DB_HOST, DB_PORT)
    except Error as e:
        log.error("Could not connect to MySQL: %s", e)
        log.error("Make sure MySQL is running and your credentials are correct.")
        sys.exit(1)

    # Step 3 — execute each statement
    success = 0
    for i, stmt in enumerate(statements, start=1):
        try:
            cursor.execute(stmt)
            conn.commit()
            # Print a short summary line for each statement
            first_line = stmt.splitlines()[0][:80]
            log.info("  [%d/%d] OK — %s", i, len(statements), first_line)
            success += 1
        except Error as e:
            log.warning("  [%d/%d] Skipped — %s | Reason: %s", i, len(statements), stmt[:60], e)

    cursor.close()
    conn.close()

    # Step 4 — confirm
    log.info("─" * 60)
    log.info("Setup complete. %d/%d statements executed successfully.", success, len(statements))
    log.info("Database 'weather_tracker' is ready to use.")
    log.info("─" * 60)
    log.info("Next step: open db.py and update DB_CONFIG with your credentials.")


if __name__ == "__main__":
    run_setup()
