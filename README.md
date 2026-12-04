# AI-Powered Attendance System

Real-time attendance from a webcam, written in **Python**. It finds faces (MediaPipe), recognises people (dlib), adds up how long each person stays in view during a class, and marks **Present / Absent**. Results are saved as CSV and, optionally, to MongoDB through a Node API. It works in **dim light** (OpenCV boost plus frame stacking) and needs only **one photo per person** (augmentation).

There are two ways to use the same Python engine:

| | How | Good for |
|---|---|---|
| **Website** (`web/`) | `python server.py`, then open http://localhost:8000 | A friendly screen: add people, run timed classes, download the register, test dim light |
| **Command line** | `python main.py` | A quick run from a terminal or a video file |

The website has **no recognition code of its own**. It only shows the camera and the results. Every face is found and recognised by the Python server (`ai_engine/server.py`), using the same code as `main.py`.

```
[ Browser: website ]  camera pictures        names, boxes, timings
        |  HTTP (JSON + JPEG)                       ^
        v                                           |
[ Python server: server.py (FastAPI) ]----------------+
    OpenCV low-light boost + frame stacking -> MediaPipe Face Mesh -> dlib 128-d encodings -> match -> timed class
        |                                   |
   server_data/ (people, classes)    [ Node.js + Express API ] -> [ MongoDB ]   (optional)
```

## Run it (the website)

You need **Python 3.9 - 3.12**. From the project folder:

```bash
cd ai_engine
pip install -r requirements.txt
pip install --no-deps face_recognition     # on purpose: otherwise pip tries to build dlib from source (10+ min, needs a compiler)
python server.py                    # prints: Rollcall server: http://127.0.0.1:8000
```

Open **http://localhost:8000** in Chrome or Edge. First build the website once (needs Node 18+), or use the hosted copy below:

```bash
cd web
npm install
npm run build                       # creates web/dist, which server.py serves automatically
```

Then in the website:

1. **People**: type a name, press **Use camera** (live video appears), press **Capture photo** (or upload one), tick the consent box, **Add person**. The server makes 12 variations of the photo with OpenCV and stores a 128-number description of each.
2. **Attendance**: set the **class length** and **how long a person must be seen** (for example a 45-minute period, present if seen for 30 minutes), press **Start class**. The server adds up the time each recognised person is in view. When time is up (or **End class now**), anyone seen long enough is **Present**, everyone else **Absent**. Download the register as CSV.
3. **Dim-light lab**: records a few seconds of one enrolled person, darkens the frames step by step with camera-like grain, and counts how often the person is still recognised with no boost, the boost, and the stacked boost. It recommends a setting.

Finished classes are also sent to the Node + MongoDB backend when it is running (see "Save to MongoDB" below). Use `python server.py --no-api` to turn that off.

### Put it online (so nothing has to run on your computer)

GitHub Pages can only host the screen, so the Python server needs its own free home. The files in `deploy/huggingface/` run it on a free Hugging Face Space (2 CPU, 16 GB RAM):

1. Create a Space at huggingface.co/new-space: SDK **Docker**, hardware **CPU basic (free)**, visibility **Public**.
2. Upload the two files from `deploy/huggingface/` (`Dockerfile` and `README.md`) to the Space. The Dockerfile downloads this repo from GitHub, builds the website and starts `ai_engine/server.py`.
3. Space -> Settings -> **Variables and secrets** -> new **Secret** named `ATTENDANCE_KEY` with a code of your choice. With it set, faces and names are only shown to people who know the code.
4. Open `https://<your-name>-<space-name>.hf.space`: that address already serves the website and the Python server together.
5. For the GitHub Pages copy too: repo -> Settings -> Secrets and variables -> Actions -> **Variables** -> new variable `SERVER_URL` = the `.hf.space` address (no trailing slash), then run the "Deploy website" workflow again.

What to expect on the free plan: the Space sleeps when nobody uses it and takes about a minute to wake up (the website shows a "waking up" screen). Its disk is not permanent, so people you enrolled can disappear when it restarts or is rebuilt; enrolment takes one photo, so re-adding is quick. To keep them for good, use paid persistent storage or add a database. Each camera picture travels to the server over the internet, so recognition runs slower than on your own computer.

To get new code after you push to GitHub: Space -> Settings -> **Factory rebuild**.

### Running only on your own computer

The GitHub Pages copy also works with `python server.py` on your own computer: it then connects to `http://localhost:8000`. Chrome may ask permission to reach local devices. `web/netlify.toml` and `web/vercel.json` are included for Netlify or Vercel.

### Honest limits

- Face recognition can be wrong, especially in poor light or between look-alikes. Use it as a convenience (a class register), not as security. There is no liveness check, so a printed photo can fool it.
- The server has no accounts. On the internet, set `ATTENDANCE_KEY` (one shared access code); without it, anyone who finds the address can see and delete the enrolled people. On your own computer you do not need it.
- One photo plus variations cannot create new head angles or expressions; add a second photo for anyone who is missed.

---

## Python engine (command line and details)

The command-line tools and the details behind the website. `main.py` does the whole job from a terminal and stores the result through a REST API in MongoDB (and always in a local CSV). `evaluate.py` measures the accuracy so you can see what actually works.

## Architecture

```
[ Webcam / video ]
        |
[ Python AI engine ]  low-light boost -> MediaPipe Face Mesh (face boxes) -> dlib 128-d encodings -> match
        |  JSON over HTTP                                             |
[ Node.js + Express API ] ---------------------------------   attendance_log.csv
        |
[ MongoDB ]
```

## How the attendance is decided

For every frame, each recognised person's time-in-view grows by the time since the previous frame. At the end of the window (default 30 s) anyone seen for more than 20 s is **Present**, everyone else **Absent**. Both numbers are command-line options.

## Quick start

Use **Python 3.9 - 3.12** and Node.js 18+.

### 1. Register people (one photo each is enough)

```
ai_engine/data/enroll/Asha/photo.jpg
ai_engine/data/enroll/Ravi/photo.jpg
```

```bash
cd ai_engine
pip install -r requirements.txt
pip install --no-deps face_recognition     # see the note in requirements.txt
python enroll.py                  # creates encodings.npz (12 augmented copies per photo by default)
```

### 2. Start the backend (optional)

```bash
cd backend
npm install
npm start                         # http://localhost:5000 - needs MongoDB (MONGO_URI to change the address)
```

### 3. Run the attendance tracker (command line)

```bash
cd ai_engine
python main.py                    # webcam, 30 s window, Present if seen for > 20 s
python main.py --no-api           # without the backend
python main.py --source class.mp4 --no-api --no-display     # from a video file
```

Useful options: `--duration`, `--present-threshold`, `--tolerance` (lower = stricter matching), `--lowlight auto|on|off`, `--stack 4` (frame stacking in the dark, 1 = off), `--camera-brightness`, `--process-every 2` (faster on slow computers).

## One photo -> many: augmentation

With one photo per person the system has seen them in one light and one pose. `enroll.py` creates extra versions of the photo (darker or brighter, blurred, noisy, slightly tilted, zoomed or shifted) and stores an encoding for each, so the person is still matched in those conditions. It **cannot** create new head angles or expressions - two or three real photos are better when available. Use `--augment 0` to turn it off.

## Low-light mode (dim rooms)

A dim room makes the camera picture dark and grainy, so faces are missed. Three things help, in this order of strength:

1. **More real light.** A lamp, or asking the camera to expose longer (`--camera-brightness`, and the website's "Camera exposure: Brighter" when the camera allows it). No software can recover a face from a nearly black picture.
2. **Frame stacking** (`--stack 4`, on by default; "Stacked" on the website). Camera grain is random, so averaging the last 4 frames cancels about half of it while the face stays the same.
3. **The boost** (`enhance` in `face_utils.py`, OpenCV): a light `cv2.GaussianBlur` on very dark frames, brightness (gamma through `cv2.LUT`), then local contrast with `cv2.createCLAHE` on the lightness channel. Frames darker than 90/255 are boosted automatically.

Brightening alone also amplifies the grain, which is why stacking comes first. The website's dim-light lab (and `evaluate.py`) measures what actually helps on your own camera instead of assuming.

## Measure it: `evaluate.py`

Put photos in these folders (they are git-ignored because faces are personal data - always get permission):

```
ai_engine/data/enroll/<Name>/photo.jpg        photo(s) used to register
ai_engine/data/test/<Name>/*.jpg              other photos of the same people (different day / angle / light)
ai_engine/data/test/_unknown/*.jpg            people who are NOT registered
```

```bash
python evaluate.py
```

It simulates dim light at several levels and reports, for every combination of **boost off/on** and **enrolment without/with augmentation**: correct %, wrong-person %, not-recognised %, face-not-found % and the false-accept rate on strangers. It also sweeps the matching threshold so you can pick `--tolerance` using numbers. Output is saved in `ai_engine/results/`.

## API

```
POST /attendance        body: JSON array of { name, attended_time, status [, session] }
                        201 { inserted: n } | 400 invalid data | 503 database not connected
GET  /attendance        latest 200 records, filters: ?session=...&name=...
GET  /health
```

```json
[{ "session": "2026-12-04T10:00:00", "name": "Asha", "attended_time": 25.3, "status": "Present" }]
```

## Project structure

```
web/               Rollcall website (React): the screen for server.py
ai_engine/
  server.py        web API for the website (FastAPI): people, live recognition, timed classes, dim-light lab
  session.py       timed-class rules (seen time -> Present / Absent), CSV
  main.py          live attendance (webcam or video)
  enroll.py        build encodings.npz from photos (+ augmentation)
  evaluate.py      accuracy / low-light / augmentation / threshold measurements
  face_utils.py    low-light boost, augmentation, FaceEngine (detect + recognise)
backend/           Express + Mongoose API (npm test runs the API tests; no database needed)
tests/             Python unit tests (no camera needed): engine, timed classes, API
```

## Tests

```bash
python -m unittest discover -s tests -v      # from the repo root (API tests need the server libraries and are skipped if missing)
cd backend && npm test
cd web && npm test
```

## Privacy

Face photos and `encodings.npz` identify real people. They are listed in `.gitignore`; keep it that way, and only enrol people who agreed to it.

## Limitations

- Recognition quality depends on the photos and lighting; use `evaluate.py` on your own data before trusting a threshold.
- No liveness check, so a printed photo can fool it.
- Face encoding runs on the CPU, so many faces per frame lowers the frame rate (`--process-every` helps).

## Tech stack

Python: OpenCV, MediaPipe Face Mesh, dlib / `face_recognition`, NumPy, FastAPI. Website: React, Vite, Tailwind CSS. Backend: Node.js, Express, MongoDB (Mongoose).

## License

MIT - see `LICENSE`.
