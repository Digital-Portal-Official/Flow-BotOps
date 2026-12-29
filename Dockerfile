FROM node:22-bookworm-slim
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY backend/src/ ./src/
COPY frontend/dist/ /app/frontend/dist/
ENV NODE_ENV=production BOTOPS_DEMO=0 FLOW_MANAGED_PROXY=1
USER node
CMD ["node","src/server.js"]
