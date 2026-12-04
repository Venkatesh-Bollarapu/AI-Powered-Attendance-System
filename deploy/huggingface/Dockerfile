# Free online home for the Python attendance server (Hugging Face Spaces, Docker).
# It downloads this project from GitHub, builds the website, and runs ai_engine/server.py,
# which then serves both the website and the face-recognition API from one address.
#
# To get the newest code after you push to GitHub: Space -> Settings -> "Factory rebuild".

FROM node:22-slim AS web
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
ARG REPO=https://github.com/Venkatesh-Bollarapu/AI-Powered-Attendance-System.git
ARG BRANCH=main
RUN git clone --depth 1 --branch ${BRANCH} ${REPO} /src
WORKDIR /src/web
# empty VITE_SERVER_URL = "the website and the server are at the same address"
RUN npm ci && VITE_SERVER_URL="" npm run build


FROM python:3.11-slim-bookworm
# libgl1 + libglib2.0-0 are needed by OpenCV
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    ATTENDANCE_API_URL=""
WORKDIR $HOME/app

COPY --from=web --chown=user /src/ai_engine/requirements.txt ai_engine/requirements.txt
RUN pip install --no-cache-dir -r ai_engine/requirements.txt && pip install --no-cache-dir --no-deps face_recognition

COPY --from=web --chown=user /src/ai_engine ai_engine
COPY --from=web --chown=user /src/web/dist web/dist

WORKDIR $HOME/app/ai_engine
EXPOSE 7860
CMD ["python", "server.py", "--host", "0.0.0.0", "--port", "7860"]
