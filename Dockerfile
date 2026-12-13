FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3 python3-pip ca-certificates \
 && pip install --break-system-packages --no-cache-dir -U "yt-dlp[default]" instaloader \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
USER node
CMD ["node", "server.js"]
