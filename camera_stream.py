
import cv2
import time
from datetime import datetime
from ultralytics import YOLO

# COCO vehicle class IDs
VEHICLE_CLASSES = {
    2: "Car",
    3: "Motorcycle",
    5: "Bus",
    7: "Truck"
}


def generate_frames():

    camera = cv2.VideoCapture(0)

    camera.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    camera.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)

    if not camera.isOpened():
        print("ERROR: Could not open webcam.")
        return

    print("ParkEase AI Detection Engine Started")

    model = YOLO("yolo11n.pt")

    frame_count = 0
    last_detections = []
    last_detection_time = time.time()
    fps = 0

    try:

        while True:

            success, frame = camera.read()

            if not success:
                break

            frame_count += 1

            # Run YOLO every 3 frames
            if frame_count % 3 == 0:

                results = model(
                    frame,
                imgsz=640,
                conf=0.35,
                classes=list(VEHICLE_CLASSES.keys()),
                verbose=False
                )

                last_detections = []

                result = results[0]

                if result.boxes is not None:

                    for box in result.boxes:

                        class_id = int(box.cls[0])
                        confidence = float(box.conf[0])

                        x1, y1, x2, y2 = map(
                            int, box.xyxy[0].tolist()
                        )

                        vehicle_name = VEHICLE_CLASSES.get(
                            class_id, "Vehicle"
                        )

                        detection = {
                            "vehicle": vehicle_name,
                            "confidence": confidence,
                            "bounding_box": {
                                "x1": x1,
                                "y1": y1,
                                "x2": x2,
                                "y2": y2
                            }
                        }

                        last_detections.append(detection)

                current_time = time.time()

                elapsed = current_time - last_detection_time

                if elapsed > 0:
                    fps = 1 / elapsed

                last_detection_time = current_time

            # Draw detection information
            display_frame = frame.copy()

            vehicle_counts = {
                "Car": 0,
                "Motorcycle": 0,
                "Bus": 0,
                "Truck": 0
            }

            for detection in last_detections:

                vehicle_name = detection["vehicle"]
                confidence = detection["confidence"]

                vehicle_counts[vehicle_name] += 1

                box = detection["bounding_box"]

                x1 = box["x1"]
                y1 = box["y1"]
                x2 = box["x2"]
                y2 = box["y2"]

                # Detection box
                cv2.rectangle(
                    display_frame,
                    (x1, y1),
                    (x2, y2),
                    (0, 255, 0),
                    2
                )

                label = f"{vehicle_name} {confidence:.0%}"

                cv2.rectangle(
                    display_frame,
                    (x1, max(0, y1 - 25)),
                    (x1 + 150, y1),
                    (0, 255, 0),
                    -1
                )

                cv2.putText(
                    display_frame,
                    label,
                    (x1 + 5, y1 - 7),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.5,
                    (0, 0, 0),
                    2
                )

            total_vehicles = len(last_detections)

            # AI Monitoring Panel
            cv2.rectangle(
                display_frame,
                (0, 0),
                (260, 125),
                (30, 30, 30),
                -1
            )

            cv2.putText(
                display_frame,
                "PARKEASE AI MONITOR",
                (10, 25),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (0, 255, 255),
                2
            )

            cv2.putText(
                display_frame,
                f"Vehicles Detected: {total_vehicles}",
                (10, 55),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.55,
                (255, 255, 255),
                1
            )

            cv2.putText(
                display_frame,
                f"Cars: {vehicle_counts['Car']}",
                (10, 80),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.5,
                (255, 255, 255),
                1
            )

            cv2.putText(
                display_frame,
                f"Bike: {vehicle_counts['Motorcycle']}  "
                f"Bus: {vehicle_counts['Bus']}  "
                f"Truck: {vehicle_counts['Truck']}",
                (10, 105),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.45,
                (255, 255, 255),
                1
            )

            # Timestamp
            timestamp = datetime.now().strftime("%d-%m-%Y %H:%M:%S")

            cv2.putText(
                display_frame,
                timestamp,
                (10, display_frame.shape[0] - 15),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.5,
                (255, 255, 255),
                1
            )

            # Encode frame
            success, buffer = cv2.imencode(
                ".jpg",
                display_frame
            )

            if not success:
                continue

            yield (
                b"--frame\r\n"
                b"Content-Type: image/jpeg\r\n\r\n"
                + buffer.tobytes()
                + b"\r\n"
            )

    finally:

        camera.release()

        print("ParkEase AI camera stopped.")
