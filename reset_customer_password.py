from werkzeug.security import generate_password_hash
from database import get_connection

email = input("Enter customer email: ")
new_password = input("Enter new password: ")

connection = get_connection()
cursor = connection.cursor()

cursor.execute(
    "SELECT id, name, email FROM users WHERE email = ?",
    (email,)
)

user = cursor.fetchone()

if user:
    hashed_password = generate_password_hash(new_password)

    cursor.execute(
        "UPDATE users SET password_hash = ? WHERE email = ?",
        (hashed_password, email)
    )

    connection.commit()
    print(f"Password reset successfully for {user['name']}!")
else:
    print("Customer not found.")

connection.close()