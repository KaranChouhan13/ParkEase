import sqlite3
import json
from pathlib import Path

BASE_DIR = Path(__file__).parent
DB_PATH = BASE_DIR / "parking.db"
SLOTS_FILE = BASE_DIR / "parking_slots.json"


def get_connection():
    connection = sqlite3.connect(DB_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA busy_timeout = 10000")
    return connection


def initialize_database():
    connection = get_connection()

    try:
        cursor = connection.cursor()

        # User accounts
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'CUSTOMER',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Parking spaces. The manual_status column separates admin
        # overrides from reservation-derived occupancy.
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS parking_slots (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slot_number TEXT UNIQUE NOT NULL,
                coordinates TEXT,
                occupancy_status TEXT NOT NULL DEFAULT 'AVAILABLE',
                manual_status TEXT NOT NULL DEFAULT 'AVAILABLE',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Reservations
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS bookings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                slot_id INTEGER NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL,
                amount REAL NOT NULL,
                status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id),
                FOREIGN KEY (slot_id) REFERENCES parking_slots(id)
            )
        """)

        # Migrate existing databases without deleting existing records.
        columns = {
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(parking_slots)"
            ).fetchall()
        }

        if "manual_status" not in columns:
            cursor.execute("""
                ALTER TABLE parking_slots
                ADD COLUMN manual_status TEXT NOT NULL DEFAULT 'AVAILABLE'
            """)

            # Preserve legacy manual OCCUPIED states where there is no
            # active reservation explaining the old occupancy value.
            cursor.execute("""
                UPDATE parking_slots
                SET manual_status = CASE
                    WHEN occupancy_status = 'OCCUPIED'
                     AND NOT EXISTS (
                         SELECT 1
                         FROM bookings
                         WHERE bookings.slot_id = parking_slots.id
                           AND bookings.status IN (
                               'CONFIRMED', 'PENDING_PAYMENT'
                           )
                     )
                    THEN 'OCCUPIED'
                    ELSE 'AVAILABLE'
                END
            """)

        # Payment records
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS payments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                booking_id INTEGER NOT NULL,
                amount REAL NOT NULL,
                payment_method TEXT NOT NULL,
                payment_status TEXT NOT NULL DEFAULT 'PENDING',
                transaction_ref TEXT UNIQUE NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (booking_id) REFERENCES bookings(id)
            )
        """)

        # Insert initial slots only when they do not already exist.
        # Do not overwrite existing admin manual-status settings on startup.
        if SLOTS_FILE.exists():
            with open(SLOTS_FILE, "r", encoding="utf-8") as file:
                slots = json.load(file)

            for slot_number, details in slots.items():
                initial_status = details.get("status", "AVAILABLE")
                cursor.execute("""
                    INSERT OR IGNORE INTO parking_slots (
                        slot_number,
                        coordinates,
                        occupancy_status,
                        manual_status
                    )
                    VALUES (?, ?, ?, ?)
                """, (
                    slot_number,
                    json.dumps(details.get("coordinates")),
                    initial_status,
                    initial_status
                ))

        connection.commit()
        print("Database initialized successfully!")

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


if __name__ == "__main__":
    initialize_database()
