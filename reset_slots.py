from database import get_connection

connection = get_connection()

connection.execute("""
    UPDATE parking_slots
    SET occupancy_status = 'AVAILABLE'
""")

connection.commit()
connection.close()

print("All 8 parking slots are now AVAILABLE.")