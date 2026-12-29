FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/bot
COPY package*.json ./
RUN npm ci --ignore-scripts --omit=dev
COPY protocol.js open.js run.js ./
ENV HOME=/tmp
USER node
ENTRYPOINT ["node","run.js"]
