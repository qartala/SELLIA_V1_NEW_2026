FROM node:20-alpine

# Install build dependencies for native modules (better-sqlite3)
RUN apk add --no-cache python3 make g++

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies (devDeps needed for tsc build)
RUN npm ci

# Copy source
COPY . .

# Build frontend (vite) + compile server TypeScript to JS
RUN npm run build

# Create data directory for SQLite DB
RUN mkdir -p /app/data

ENV NODE_ENV=production

EXPOSE 3001

VOLUME ["/app/data"]

# Run compiled JS directly with Node — no tsx overhead
CMD ["node", "dist-server/server/index.js"]
