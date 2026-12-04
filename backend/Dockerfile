# --- AI-Powered-Attendance-System backend ---
# This Dockerfile only builds the Node/Express API + MongoDB layer.
# The ai_engine/ folder (webcam + face_recognition) needs a physical camera
# and a display, so it is NOT containerized here - it keeps running on your
# own machine and simply POSTs results to wherever this API is deployed.

FROM node:24-alpine

WORKDIR /app

# Install dependencies first so this layer is cached unless package*.json changes
COPY package*.json ./
RUN npm ci --omit=dev

# Copy the rest of the app
COPY . .

ENV NODE_ENV=production
EXPOSE 5000

# Run as a non-root user for security
USER node

CMD ["node", "index.js"]
