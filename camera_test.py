import cv2
camera = cv2.VideoCapture(0)
if not camera.isOpened():
    print("Error: Could not open camera.")
    exit()
print("Camera opened successfully.")
print("Press 'q' to quit.")
while True:
    success, frame = camera.read()
    if not success:
        print("Error: Could not read frame.")
        break
    cv2.imshow("Smart Parking - Live Camera", cv2.flip(frame, 1))
    if cv2.waitKey(1) & 0xFF == ord('q'):
        break
camera.release()
cv2.destroyAllWindows()