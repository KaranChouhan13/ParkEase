
from database import get_connection
from werkzeug.security import generate_password_hash
from getpass import getpass

print("=== Smart Parking System | Admin Setup ===")

name = input("Enter admin name: ").strip()
email = input("Enter admin email: ").strip().lower()
password = getpass("Enter admin password: ")
confirm_password = getpass("Confirm admin password: ")

if not name or not email or not password:
    print("All fields are required.")
    raise SystemExit

if password != confirm_password:
    print("Passwords do not match.")
    raise SystemExit

if len(password) < 8:
    print("Password must contain at least 8 characters.")
    raise SystemExit

connection = get_connection()

try:
    existing = connection.execute(
        "SELECT id FROM users WHERE email = ?",
        (email,)
    ).fetchone()

    if existing:
        print("An account with this email already exists.")
    else:
        password_hash = generate_password_hash(password)

        connection.execute("""
            INSERT INTO users (name, email, password_hash, role)
            VALUES (?, ?, ?, 'ADMIN')
        """, (name, email, password_hash))

        connection.commit()
        print("Administrator account created successfully!")

except Exception as error:
    connection.rollback()
    print("Admin creation failed:", error)

finally:
    connection.close()
