# NavDU admin panel — Next.js standalone (runner) + migratsiya/seed (tools)
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# tools: drizzle migratsiya, seed va owner akkaunti (to'liq manba + dev bog'liqliklar)
FROM deps AS tools
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
CMD ["sh", "-c", "npm run db:migrate && npm run db:seed"]

FROM deps AS build
COPY . .
# rewrites (sayt suratlari /img, /nsu ...) build vaqtida hisoblanadi
ARG SITE_INTERNAL_ORIGIN=http://web:3000
ENV NEXT_TELEMETRY_DISABLED=1 SITE_INTERNAL_ORIGIN=$SITE_INTERNAL_ORIGIN
# Next build modullarni yuklaydi, db/client.ts esa production'da DATABASE_URL talab qiladi.
# Bu soxta manzil faqat build bosqichida: pg Pool ulanishni so'rov kelgandagina ochadi, runner'ga o'tmaydi.
RUN DATABASE_URL=postgres://build:build@127.0.0.1:1/build npm run build

FROM node:22-alpine AS runner
LABEL app=navdu-admin
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3100 HOSTNAME=0.0.0.0 UPLOAD_DIR=/app/uploads
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
RUN mkdir -p /app/uploads /app/.next/cache && chown -R node:node /app/uploads /app/.next/cache
USER node
EXPOSE 3100
CMD ["node", "server.js"]
