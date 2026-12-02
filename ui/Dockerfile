# ── Frontend Dockerfile ────────────────────────────────────
# Multi-stage build for the React + Vite UI
FROM node:22-alpine AS base
WORKDIR /app

# ── Dependencies stage ─────────────────────────────────────
FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm ci

# ── Build stage ────────────────────────────────────────────
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ── Serve via nginx ────────────────────────────────────────
FROM nginx:alpine AS runner
COPY --from=build /app/dist /usr/share/nginx/html
# SPA fallback + API proxy — uses envsubst to template ${API_URL}
COPY nginx.conf /etc/nginx/templates/default.conf.template
ENV API_URL=http://api:3001
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
