# 🚗 ParkEase – Smart Parking Management System

**ParkEase** is a Smart Parking Management System designed to simplify parking operations through real-time parking slot monitoring, vehicle detection, and online slot booking.

The system provides separate interfaces for customers and administrators, helping users find and reserve parking spaces while allowing administrators to monitor parking availability and manage bookings efficiently.

## ✨ Features

### 👤 Customer Module
- User registration and secure login.
- View available and occupied parking slots.
- Book parking slots for selected time periods.
- Hourly parking charges.
- Simulated payment functionality.
- View booking history.
- Cancel eligible bookings.

### 🛠️ Admin Module
- Dedicated administrator dashboard.
- Monitor parking slot availability.
- View reserved and occupied slots.
- Manage parking slot status manually.
- View and manage customer bookings.
- Monitor parking operations.

### 📷 Smart Vehicle Detection
- Live webcam feed using OpenCV.
- Vehicle detection using YOLO.
- Real-time visual monitoring of parking areas.
- Automatic vehicle detection to support parking occupancy monitoring.

## 🧰 Technology Stack

| Component | Technology |
|---|---|
| Backend | Python, Flask |
| Frontend | HTML, CSS, JavaScript |
| Database | SQLite |
| Computer Vision | OpenCV |
| Object Detection | YOLO (Ultralytics) |
| Version Control | Git & GitHub |

## ⚙️ Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/KaranChouhan13/ParkEase.git
```

### 2. Navigate to the project directory

```bash
cd ParkEase
```

### 3. Create a virtual environment

```bash
python -m venv venv
```

### 4. Activate the virtual environment

**Windows PowerShell:**

```powershell
.\venv\Scripts\Activate.ps1
```

### 5. Install dependencies

```bash
pip install -r requirements.txt
```

### 6. Run the application

```bash
python app.py
```

### 7. Open in your browser

```text
http://127.0.0.1:5000
```

## 🗂️ Project Structure

```text
ParkEase/
│
├── Static/
│   ├── css/
│   │   └── dashboard.css
│   └── js/
│       ├── customer.js
│       └── dashboard.js
│
├── Templates/
│   └── admin_dashboard.html
│
├── app.py
├── database.py
├── camera_stream.py
├── parking_slots.json
├── requirements.txt
├── .gitignore
└── README.md
```

*Additional templates, modules, and supporting files may be present in the repository.*

## 💳 Payment System

ParkEase includes a simulated payment workflow for demonstrating the parking booking process. It is intended for project demonstration and does not process real financial transactions.

## 🎯 Project Objective

The primary objective of ParkEase is to reduce parking-related congestion and improve parking space utilization by providing a centralized platform for parking monitoring, reservation, and management.

## 🔮 Future Enhancements

- Integration with real payment gateways.
- Automated number plate recognition.
- IoT-based parking sensors.
- Cloud-based deployment.
- Mobile application integration.
- Advanced parking analytics and reporting.

## 👨‍💻 Developer

**Karan Chouhan**

GitHub: [KaranChouhan13](https://github.com/KaranChouhan13)

Project Repository: [ParkEase](https://github.com/KaranChouhan13/ParkEase)

---

⭐ If you find this project interesting, consider giving the repository a star!
