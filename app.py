from auth import auth_bp, login_required, role_required
from flask import Flask, jsonify, render_template, redirect, url_for, session
import json
from flask import Response,session, request
from camera_stream import generate_frames
from pathlib import Path
from datetime import datetime, timezone
from math import ceil
from database import get_connection
from flask import render_template
import uuid
from datetime import datetime, timezone

app = Flask(__name__)
app.config["SECRET_KEY"] = "change-this-to-a-long-random-secret"
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

app.register_blueprint(auth_bp)
# Location of the parking data file
DATA_FILE = Path(__file__).parent / "parking_slots.json"

# Create default parking slots if the JSON file doesn't exist
DEFAULT_SLOTS = {
    "A1": {"coordinates": None, "status": "AVAILABLE"},
    "A2": {"coordinates": None, "status": "AVAILABLE"},
    "A3": {"coordinates": None, "status": "AVAILABLE"},
    "A4": {"coordinates": None, "status": "AVAILABLE"},
    "B1": {"coordinates": None, "status": "AVAILABLE"},
    "B2": {"coordinates": None, "status": "AVAILABLE"},
    "B3": {"coordinates": None, "status": "AVAILABLE"},
    "B4": {"coordinates": None, "status": "AVAILABLE"}
}


def load_slots():
    try:
        if not DATA_FILE.exists() or DATA_FILE.stat().st_size == 0:
            save_slots(DEFAULT_SLOTS)

        with open(DATA_FILE, "r") as file:
            return json.load(file)

    except json.JSONDecodeError:
        save_slots(DEFAULT_SLOTS)
        return DEFAULT_SLOTS


def save_slots(slots):
    with open(DATA_FILE, "w") as file:
        json.dump(slots, file, indent=4)



# HOME PAGE
@app.route("/")
def home():
    return render_template("home.html")

# LOGIN PAGE
@app.route("/login")
def login_page():
    if session.get("user_id"):
        if session.get("role") == "ADMIN":
            return redirect(url_for("admin_page"))

        return redirect(url_for("customer_page"))

    return render_template("login.html")


# REGISTRATION PAGE
@app.route("/register")
def register_page():
    if session.get("user_id"):
        return redirect(url_for("home"))

    return render_template("register.html")


# ADMIN DASHBOARD PAGE
@app.route("/admin/dashboard")
@login_required
@role_required("ADMIN")
def admin_page():
    return render_template("admin_dashboard.html")


# CUSTOMER DASHBOARD PAGE
@app.route("/customer/dashboard")
@login_required
@role_required("CUSTOMER")
def customer_page():
    return render_template("customer_dashboard.html")

@app.route("/api/slots", methods=["GET"])
def get_slots():
    slots = load_slots()
    connection = get_connection()

    try:
        now = datetime.now(timezone.utc)

        active_bookings = connection.execute("""
            SELECT
                s.slot_number,
                b.start_time,
                b.end_time
            FROM bookings b
            JOIN parking_slots s ON b.slot_id = s.id
            WHERE b.status = 'CONFIRMED'
        """).fetchall()

        occupied_slots = set()

        for booking in active_bookings:
            start_time = datetime.fromisoformat(booking["start_time"])
            end_time = datetime.fromisoformat(booking["end_time"])

            if start_time.tzinfo is None:
                start_time = start_time.replace(tzinfo=timezone.utc)

            if end_time.tzinfo is None:
                end_time = end_time.replace(tzinfo=timezone.utc)

            if start_time <= now <= end_time:
                occupied_slots.add(booking["slot_number"])

        for slot_id, slot_data in slots.items():
            if slot_id in occupied_slots:
                slot_data["status"] = "OCCUPIED"

        available = sum(
            1 for slot in slots.values()
            if slot["status"] == "AVAILABLE"
        )

        occupied = sum(
            1 for slot in slots.values()
            if slot["status"] == "OCCUPIED"
        )

        return jsonify({
            "total": len(slots),
            "available": available,
            "occupied": occupied,
            "slots": slots
        })

    except Exception as error:
        print("Slot status error:", error)

        return jsonify({
            "error": "Unable to fetch parking slots."
        }), 500

    finally:
        connection.close()


@app.route("/api/admin/slots/<slot_id>/status", methods=["POST"])
@login_required
@role_required("ADMIN")
def update_slot_status(slot_id):

    data = request.get_json()

    if not data or "status" not in data:
        return jsonify({"error": "Status is required"}), 400

    new_status = data["status"].upper()

    if new_status not in ["AVAILABLE", "OCCUPIED"]:
        return jsonify({"error": "Invalid slot status"}), 400

    slots = load_slots()

    if slot_id not in slots:
        return jsonify({"error": "Slot not found"}), 404

    connection = get_connection()

    try:
        # Find the slot in SQLite
        slot = connection.execute(
            "SELECT id FROM parking_slots WHERE slot_number = ?",
            (slot_id,)
        ).fetchone()

        if not slot:
            return jsonify({"error": "Slot not found in database"}), 404

        slot_db_id = slot["id"]

        # Prevent manually freeing a slot with an active booking
        if new_status == "AVAILABLE":
            active_booking = connection.execute("""
                SELECT id
                FROM bookings
                WHERE slot_id = ?
                AND status IN ('CONFIRMED', 'PENDING_PAYMENT')
                LIMIT 1
            """, (slot_db_id,)).fetchone()

            if active_booking:
                return jsonify({
                    "error": "This slot has an active booking and cannot be marked available."
                }), 400

        # Update SQLite
        connection.execute("""
            UPDATE parking_slots
            SET occupancy_status = ?
            WHERE id = ?
        """, (new_status, slot_db_id))

        connection.commit()

        # Update JSON
        slots[slot_id]["status"] = new_status
        save_slots(slots)

        return jsonify({
            "message": f"Slot {slot_id} updated successfully",
            "slot": slots[slot_id]
        }), 200

    except Exception as error:
        connection.rollback()
        return jsonify({"error": str(error)}), 500

    finally:
        connection.close()

@app.route("/api/admin/dashboard", methods=["GET"])
@login_required
@role_required("ADMIN")
def admin_dashboard():

    return jsonify({
        "message": "Welcome to the Admin Dashboard",
        "access": "ADMIN"
    })

# ==========================================
# ADMIN: BOOKING MANAGEMENT
# ==========================================

@app.route("/api/admin/bookings", methods=["GET"])
@login_required
@role_required("ADMIN")
def admin_get_bookings():

    connection = get_connection()

    try:
        bookings = connection.execute("""
            SELECT
                b.id AS booking_id,
                u.name AS customer_name,
                u.email AS customer_email,
                p.slot_number,
                b.start_time,
                b.end_time,
                b.amount,
                b.status AS booking_status,
                b.created_at,
                (
                    SELECT payment_status
                    FROM payments
                    WHERE booking_id = b.id
                    ORDER BY id DESC
                    LIMIT 1
                ) AS payment_status,
                (
                    SELECT payment_method
                    FROM payments
                    WHERE booking_id = b.id
                    ORDER BY id DESC
                    LIMIT 1
                ) AS payment_method
            FROM bookings b
            JOIN users u ON b.user_id = u.id
            JOIN parking_slots p ON b.slot_id = p.id
            ORDER BY b.created_at DESC
        """).fetchall()

        return jsonify({
            "bookings": [dict(row) for row in bookings]
        })

    except Exception as e:
        print("Admin booking fetch error:", e)
        return jsonify({"error": "Unable to fetch bookings."}), 500

    finally:
        connection.close()


# ADMIN: CANCEL BOOKING
@app.route(
    "/api/admin/bookings/<int:booking_id>/cancel",
    methods=["POST"]
)
@login_required
@role_required("ADMIN")
def admin_cancel_booking(booking_id):

    connection = get_connection()

    try:
        connection.execute("BEGIN IMMEDIATE")

        booking = connection.execute("""
            SELECT id, slot_id, status
            FROM bookings
            WHERE id = ?
        """, (booking_id,)).fetchone()

        if not booking:
            connection.rollback()
            return jsonify({"error": "Booking not found."}), 404

        if booking["status"] not in ("PENDING_PAYMENT", "CONFIRMED"):
            connection.rollback()
            return jsonify({
                "error": "This booking cannot be cancelled."
            }), 400

        connection.execute("""
            UPDATE bookings
            SET status = 'CANCELLED'
            WHERE id = ?
        """, (booking_id,))

        # Release the slot only if no other active booking uses it.
        active_booking = connection.execute("""
            SELECT id
            FROM bookings
            WHERE slot_id = ?
              AND status NOT IN ('CANCELLED', 'COMPLETED')
            LIMIT 1
        """, (booking["slot_id"],)).fetchone()

        if not active_booking:
            connection.execute("""
                UPDATE parking_slots
                SET occupancy_status = 'AVAILABLE'
                WHERE id = ?
            """, (booking["slot_id"],))

        connection.commit()

        return jsonify({
            "message": f"Booking #{booking_id} cancelled successfully."
        })

    except Exception as e:
        connection.rollback()
        print("Admin cancellation error:", e)

        return jsonify({
            "error": "Unable to cancel booking."
        }), 500

    finally:
        connection.close()


@app.route("/api/admin/customers", methods=["GET"])
@login_required
@role_required("ADMIN")
def get_admin_customers():

    connection = get_connection()

    try:
        customers = connection.execute("""
            SELECT
                u.id,
                u.name,
                u.email,
                u.created_at,
                COUNT(b.id) AS total_bookings
            FROM users u
            LEFT JOIN bookings b ON u.id = b.user_id
            WHERE u.role = 'CUSTOMER'
            GROUP BY u.id, u.name, u.email, u.created_at
            ORDER BY u.created_at DESC
        """).fetchall()

        return jsonify({
            "customers": [dict(customer) for customer in customers],
            "total": len(customers)
        }), 200

    except Exception as error:
        return jsonify({"error": str(error)}), 500

    finally:
        connection.close()


# ==========================================
# ADMIN: PAYMENT MANAGEMENT
# ==========================================

@app.route("/api/admin/payments", methods=["GET"])
@login_required
@role_required("ADMIN")
def admin_get_payments():

    connection = get_connection()

    try:
        payments = connection.execute("""
            SELECT
                p.id AS payment_id,
                p.booking_id,
                u.name AS customer_name,
                u.email AS customer_email,
                p.amount,
                p.payment_method,
                p.payment_status,
                p.transaction_ref,
                p.created_at,
                s.slot_number
            FROM payments p
            JOIN bookings b ON p.booking_id = b.id
            JOIN users u ON b.user_id = u.id
            JOIN parking_slots s ON b.slot_id = s.id
            ORDER BY p.created_at DESC
        """).fetchall()

        total_revenue = connection.execute("""
            SELECT COALESCE(SUM(amount), 0)
            FROM payments
            WHERE payment_status = 'SUCCESS'
        """).fetchone()[0]

        successful_payments = connection.execute("""
            SELECT COUNT(*)
            FROM payments
            WHERE payment_status = 'SUCCESS'
        """).fetchone()[0]

        total_transactions = connection.execute("""
            SELECT COUNT(*) FROM payments
        """).fetchone()[0]

        return jsonify({
            "payments": [dict(payment) for payment in payments],
            "total_revenue": total_revenue,
            "successful_payments": successful_payments,
            "total_transactions": total_transactions
        }), 200

    except Exception as error:
        print("Admin payment fetch error:", error)

        return jsonify({
            "error": "Unable to fetch payment records."
        }), 500

    finally:
        connection.close()

@app.route("/video_feed")
@login_required
@role_required("ADMIN")
def video_feed():
    return Response(
        generate_frames(),
        mimetype="multipart/x-mixed-replace; boundary=frame"
    )


# ==========================================
# CUSTOMER BOOKING SYSTEM
# ==========================================

HOURLY_RATE = 40


def parse_booking_time(value):
    """Convert ISO datetime into normalized UTC datetime."""

    try:
        dt = datetime.fromisoformat(
            value.replace("Z", "+00:00")
        )

        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)

        return dt.astimezone(timezone.utc)

    except (ValueError, AttributeError):
        return None


# CUSTOMER: GET AVAILABLE SLOTS
@app.route("/api/customer/slots", methods=["GET"])
@login_required
@role_required("CUSTOMER")
def customer_slots():

    connection = get_connection()

    slots = connection.execute("""
        SELECT id, slot_number, occupancy_status
        FROM parking_slots
        ORDER BY slot_number
    """).fetchall()

    result = []

    for slot in slots:

        result.append({
            "id": slot["id"],
            "slot_number": slot["slot_number"],
            "status": slot["occupancy_status"]
        })

    connection.close()

    return jsonify({"slots": result})


# CUSTOMER: GET PRICING
@app.route("/api/customer/pricing", methods=["GET"])
@login_required
@role_required("CUSTOMER")
def customer_pricing():

    return jsonify({
        "hourly_rate": HOURLY_RATE,
        "currency": "INR",
        "currency_symbol": "₹"
    })


# CUSTOMER: CREATE BOOKING
@app.route("/api/customer/bookings", methods=["POST"])
@login_required
@role_required("CUSTOMER")
def create_booking():

    data = request.get_json()

    if not data:
        return jsonify({"error": "Invalid request data."}), 400

    slot_id = data.get("slot_id")
    start_time = parse_booking_time(data.get("start_time", ""))
    end_time = parse_booking_time(data.get("end_time", ""))

    if not slot_id or not start_time or not end_time:
        return jsonify({
            "error": "Slot, start time and end time are required."
    }), 400

    if end_time <= start_time:
        return jsonify({
            "error": "End time must be after start time."
        }), 400

    duration_seconds = (
        end_time - start_time
    ).total_seconds()

    if duration_seconds < 1800:
        return jsonify({
            "error": "Minimum booking duration is 30 minutes."
        }), 400

    if duration_seconds > 86400:
        return jsonify({
            "error": "Maximum booking duration is 24 hours."
        }), 400

    duration_hours = ceil(duration_seconds / 3600)

    amount = duration_hours * HOURLY_RATE

    user_id = session["user_id"]

    connection = get_connection()

    try:

        # Prevent simultaneous booking requests from
        # creating overlapping reservations.
        connection.execute("BEGIN IMMEDIATE")

        slot = connection.execute("""
            SELECT id, slot_number, occupancy_status
            FROM parking_slots
            WHERE id = ?
        """, (slot_id,)).fetchone()

        if not slot:
            connection.rollback()

            return jsonify({
                "error": "Parking slot not found."
            }), 404

        if slot["occupancy_status"] != "AVAILABLE":
            connection.rollback()

            return jsonify({
                "error": "This parking slot is currently occupied."
            }), 400

        # Check overlapping bookings
        overlapping = connection.execute("""
            SELECT id
            FROM bookings
            WHERE slot_id = ?
              AND status NOT IN ('CANCELLED', 'COMPLETED')
              AND start_time < ?
              AND end_time > ?
        """, (
            slot_id,
            end_time.isoformat(),
            start_time.isoformat()
        )).fetchone()

        if overlapping:
            connection.rollback()

            return jsonify({
                "error": "This slot is already booked for the selected time."
            }), 409

        cursor = connection.execute("""
            INSERT INTO bookings (
                user_id,
                slot_id,
                start_time,
                end_time,
                amount,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?)
        """, (
            user_id,
            slot_id,
            start_time.isoformat(),
            end_time.isoformat(),
            amount,
            "PENDING_PAYMENT"
        ))

        booking_id = cursor.lastrowid

# Mark slot as occupied/reserved immediately
        connection.execute("""
        UPDATE parking_slots
        SET occupancy_status = 'OCCUPIED'
        WHERE id = ?
        """, (slot_id,))

        connection.commit()

        return jsonify({
            "message": "Booking created successfully.",
            "booking": {
                "booking_id": booking_id,
                "slot_number": slot["slot_number"],
                "start_time": start_time.isoformat(),
                "end_time": end_time.isoformat(),
                "duration_hours": duration_hours,
                "hourly_rate": HOURLY_RATE,
                "amount": amount,
                "status": "PENDING_PAYMENT"
            }
        }), 201

    except Exception as e:

        connection.rollback()

        print("Booking error:", e)

        return jsonify({
            "error": "Unable to create booking."
        }), 500

    finally:
        connection.close()


# CUSTOMER: VIEW MY BOOKINGS
@app.route("/api/customer/bookings", methods=["GET"])
@login_required
@role_required("CUSTOMER")
def get_customer_bookings():

    user_id = session["user_id"]

    connection = get_connection()

    bookings = connection.execute("""
        SELECT
            b.id,
            b.start_time,
            b.end_time,
            b.amount,
            b.status,
            b.created_at,
            p.slot_number
        FROM bookings b
        JOIN parking_slots p ON b.slot_id = p.id
        WHERE b.user_id = ?
        ORDER BY b.created_at DESC
    """, (user_id,)).fetchall()

    connection.close()

    return jsonify({
        "bookings": [dict(row) for row in bookings]
    })


# CUSTOMER: CANCEL BOOKING
@app.route(
    "/api/customer/bookings/<int:booking_id>/cancel",
    methods=["POST"]
)
@login_required
@role_required("CUSTOMER")
def cancel_booking(booking_id):

    user_id = session["user_id"]

    connection = get_connection()

    booking = connection.execute("""
        SELECT id, slot_id, status, start_time
        FROM bookings
        WHERE id = ? AND user_id = ?
    """, (booking_id, user_id)).fetchone()

    if not booking:
        connection.close()

        return jsonify({
            "error": "Booking not found."
        }), 404

    if booking["status"] not in (
        "PENDING_PAYMENT", "CONFIRMED"
    ):
        connection.close()

        return jsonify({
            "error": "This booking cannot be cancelled."
        }), 400

    start_time = parse_booking_time(
        booking["start_time"]
    )

    if start_time and start_time <= datetime.now(timezone.utc):
        connection.close()

        return jsonify({
            "error": "Started bookings cannot be cancelled."
        }), 400

    connection.execute("""
        UPDATE bookings
        SET status = 'CANCELLED'
        WHERE id = ? AND user_id = ?
    """, (booking_id, user_id))
    # Release the parking slot
    connection.execute("""
    UPDATE parking_slots
    SET occupancy_status = 'AVAILABLE'
    WHERE id = ?
    """, (booking["slot_id"],))
    connection.commit()
    connection.close()

    return jsonify({
        "message": "Booking cancelled successfully."
    })

# ==========================================
# CUSTOMER PAYMENT SYSTEM
# ==========================================

@app.route("/api/customer/bookings/<int:booking_id>/pay", methods=["POST"])
@login_required
@role_required("CUSTOMER")
def process_payment(booking_id):

    data = request.get_json(silent=True) or {}
    payment_method = data.get("payment_method", "").upper()

    allowed_methods = ["UPI", "CARD", "CASH"]

    if payment_method not in allowed_methods:
        return jsonify({
            "error": "Please select a valid payment method."
        }), 400

    user_id = session["user_id"]
    connection = get_connection()

    try:
        connection.execute("BEGIN IMMEDIATE")

        booking = connection.execute("""
            SELECT id, user_id, amount, status, start_time
            FROM bookings
            WHERE id = ? AND user_id = ?
        """, (booking_id, user_id)).fetchone()

        if not booking:
            connection.rollback()
            return jsonify({
                "error": "Booking not found."
            }), 404

        if booking["status"] != "PENDING_PAYMENT":
            connection.rollback()
            return jsonify({
                "error": "This booking is not awaiting payment."
            }), 400

        amount = booking["amount"]

        transaction_ref = (
            "PARK-" + uuid.uuid4().hex[:12].upper()
        )

        # Simulated successful payment
        connection.execute("""
            INSERT INTO payments (
                booking_id,
                amount,
                payment_method,
                payment_status,
                transaction_ref
            )
            VALUES (?, ?, ?, ?, ?)
        """, (
            booking_id,
            amount,
            payment_method,
            "SUCCESS",
            transaction_ref
        ))

        # Confirm booking after successful payment
        connection.execute("""
            UPDATE bookings
            SET status = 'CONFIRMED'
            WHERE id = ? AND user_id = ?
        """, (booking_id, user_id))

        connection.commit()

        return jsonify({
            "message": "Payment successful!",
            "payment": {
                "booking_id": booking_id,
                "amount": amount,
                "payment_method": payment_method,
                "payment_status": "SUCCESS",
                "transaction_ref": transaction_ref
            }
        }), 200

    except Exception as error:
        connection.rollback()
        print("Payment error:", error)

        return jsonify({
            "error": "Payment processing failed."
        }), 500

    finally:
        connection.close()

if __name__ == "__main__":
    app.run(debug=True)