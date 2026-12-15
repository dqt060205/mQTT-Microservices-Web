FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app/services/user-service

COPY services/user-service/package*.json ./
RUN npm ci --omit=dev

COPY services/user-service/prisma ./prisma
RUN npx prisma generate

COPY services/user-service/src ./src
COPY infrastructure/render/start-service.mjs /app/infrastructure/render/start-service.mjs

ENV NODE_ENV=production
EXPOSE 3001
USER node

CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
