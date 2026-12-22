# ─── PricePulse — multi-stage Dockerfile ─────────────────────────────────────
# Stage 1: deps (cached layer with node_modules)
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

# Stage 2: build (Prisma client + Next.js production build)
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Build-time DB is only used to generate the client; schema push happens at runtime.
RUN DATABASE_URL="file:./prisma/build.db" npx prisma generate \
 && DATABASE_URL="file:./prisma/build.db" npx prisma db push --skip-generate \
 && npm run build

# Stage 3: runtime (app server + worker share the same image)
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup -S pricepulse && adduser -S pricepulse -G pricepulse

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/next.config.mjs ./next.config.mjs
COPY --from=builder /app/src ./src
COPY --from=builder /app/tsconfig.json ./tsconfig.json

RUN chown -R pricepulse:pricepulse /app
USER pricepulse

EXPOSE 3000

# Default: web app. The worker service overrides the command (see docker-compose.yml).
CMD ["npx", "next", "start", "-p", "3000", "-H", "0.0.0.0"]
