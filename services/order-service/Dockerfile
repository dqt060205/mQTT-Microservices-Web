FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app/services/order-service

COPY services/order-service/package*.json ./
RUN npm ci --omit=dev

COPY services/order-service/prisma ./prisma
RUN npx prisma generate

COPY services/order-service/src ./src
COPY infrastructure/render/start-service.mjs /app/infrastructure/render/start-service.mjs

ENV NODE_ENV=production
EXPOSE 3004
USER node

# Apply committed migrations, then start the API
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
