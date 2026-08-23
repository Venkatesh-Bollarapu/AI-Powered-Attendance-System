# AI-Powered-Attendance-System
An intelligent **real-time attendance system** that uses **Face Recognition + Computer Vision + Backend API** to automatically detect, track, and store attendance data.

---

## 🚀 Features

* 🎥 Real-time face detection using MediaPipe
* 🧠 Face recognition using `face_recognition`
* ⏱️ Tracks how long each person is present
* ✅ Automatically marks **Present / Absent**
* 📡 Sends data to backend API (Node.js)
* 🗄️ Stores attendance in MongoDB
* 📊 Displays attendance summary

---

## 🧠 System Architecture

```
[ Webcam ]
     ↓
[ Python AI Engine ]
     ↓ (JSON API)
[ Node.js Backend ]
     ↓
[ MongoDB Database ]
```

---

## 🛠️ Tech Stack

### 👁️ AI / Computer Vision

* Python
* OpenCV
* MediaPipe
* face_recognition
* NumPy

### 🌐 Backend

* Node.js
* Express.js
* MongoDB (Mongoose)

---

## 📂 Project Structure

```
AI-Attendance-Tracking-System/
│
├── backend/
│   ├── index.js
│   ├── package.json
│
├── ai_engine/
│   ├── main.py
│   ├── encodings.pickle
│   ├── requirements.txt
│
├── README.md
├── LICENSE
```

---

## ⚙️ Installation & Setup

### 1️⃣ Clone Repository

```bash
git clone https://github.com/your-username/AI-Attendance-Tracking-System.git
cd AI-Attendance-Tracking-System
```

---

### 2️⃣ Setup Backend

```bash
cd backend
npm install
node index.js
```

✔ Server runs on: `http://localhost:5000`

---

### 3️⃣ Setup AI Engine

```bash
cd ai_engine
pip install -r requirements.txt
python main.py
```

---

## ▶️ How It Works

1. Webcam captures live video
2. Faces are detected using MediaPipe
3. Encodings are compared with known faces
4. Recognized individuals are tracked
5. Time spent is calculated
6. After 30 seconds:

   * > 20 sec → **Present**
   * else → **Absent**
7. Data is sent to backend API
8. Stored in MongoDB

---

## 📡 API Endpoint

```
POST /attendance
```

### Example Request

```json
[
  {
    "name": "John",
    "attended_time": 25.3,
    "status": "Present"
  }
]
```

---

## 🐳 Docker & Deployment (Render)

Only the **backend** (Node/Express + MongoDB) is deployed to the cloud. `ai_engine/` needs a physical webcam and a display window, so it keeps running on your own machine and posts results to the deployed backend's URL.

### Run the backend with Docker locally

```bash
cd AI-Powered-Attendance-System/backend
docker compose up --build
```

This starts the API on `http://localhost:5000` alongside a local MongoDB container.

### Deploy the backend to Render

1. Create a free MongoDB Atlas cluster and copy its connection string.
2. In Render, click **New > Web Service**, connect this repo, and either:
   - let Render pick up `render.yaml` automatically (Blueprint), or
   - manually set **Root Directory** to `AI-Powered-Attendance-System/backend` and **Runtime** to `Docker`.
3. Add an environment variable `MONGODB_URI` with your Atlas connection string.
4. Deploy. Render assigns the port automatically via `PORT`, which `index.js` now reads.
5. Once live, point your local `ai_engine/main.py` at it:
   ```bash
   export BACKEND_API_URL="https://your-app.onrender.com/attendance"
   python main.py
   ```

---

## 💡 Real-World Use Cases

* 🏫 Schools & Colleges
* 🏢 Office attendance systems
* 🏭 Workforce monitoring
* 🧪 Labs & restricted areas

---

## 🚧 Future Improvements

* Web dashboard (React)
* Multi-camera support
* Cloud deployment
* Authentication system
* Improved accuracy with deep learning

---

## 👨‍💻 Author

**Venkatesh Bollarapu**

---

## ⭐ Support
If you like this project, give it a ⭐ on GitHub!.
