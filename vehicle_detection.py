import cv2
from ultralytics import YOLO

model = YOLO("yolo11n.pt")

camera = cv2.VideoCapture(0)

camera.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
camera.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)

if not camera.isOpened():
    print("ERROR: Could not open webcam.")
    exit()

print("Live YOLO detection started.")
print("Press Q to quit.")

frame_count = 0
last_result = None

while True:
    success, frame = camera.read()

    if not success:
        print("ERROR: Could not read camera frame.")
        break

    frame_count += 1

    if frame_count % 3 == 0:
        results = model(
            frame,
            imgsz=320,
            conf=0.4,
            verbose=False
        )

        last_result = results[0].plot()

    if last_result is not None:
        cv2.imshow("Smart Parking - YOLO Detection", last_result)
    else:
        cv2.imshow("Smart Parking - YOLO Detection", frame)

    if cv2.waitKey(1) & 0xFF == ord("q"):
        break

camera.release()
cv2.destroyAllWindows()