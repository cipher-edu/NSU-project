# nsuni.uz — Next.js standalone build
# Build vaqtida ADMIN_API_URL yo'q: sahifalar zaxira JSON (src/content, i18n) bilan quriladi.
# Runtime env: ADMIN_API_URL (masalan http://admin:3100), REVALIDATE_SECRET — sahifalar ISR orqali
# 5 daqiqada yoki admin POST /api/revalidate chaqirganda admin API'dan qayta quriladi.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine
LABEL app=navdu-web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
# ISR keshi (.next/cache, .next/server) runtime'da yoziladi — fayllar node foydalanuvchisiga tegishli.
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# Zaxira tarjimalar runtime'da ham o'qiladi (admin API ishlamay qolganda): src/lib/translate.ts
COPY --from=build --chown=node:node /app/i18n ./i18n
USER node
EXPOSE 3000
CMD ["node", "server.js"]
