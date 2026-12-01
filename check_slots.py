import json
from pathlib import Path

file_path = Path(__file__).parent / "parking_slots.json"

slots = {
    "A1": {"coordinates": None, "status": "AVAILABLE"},
    "A2": {"coordinates": None, "status": "AVAILABLE"},
    "A3": {"coordinates": None, "status": "AVAILABLE"},
    "A4": {"coordinates": None, "status": "AVAILABLE"},
    "B1": {"coordinates": None, "status": "AVAILABLE"},
    "B2": {"coordinates": None, "status": "AVAILABLE"},
    "B3": {"coordinates": None, "status": "AVAILABLE"},
    "B4": {"coordinates": None, "status": "AVAILABLE"}
}

with open(file_path, "w") as file:
    json.dump(slots, file, indent=4)

print("Slots reset successfully!")
print(json.dumps(json.loads(file_path.read_text()), indent=4))