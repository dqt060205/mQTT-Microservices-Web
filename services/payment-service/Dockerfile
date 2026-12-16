FROM node:22-alpine

# Prisma's query engine needs openssl on Alpine
RUN apk add --no-cache openssl

WORKDIR /app/services/payment-service

COPY services/payment-service/package*.json ./
RUN npm ci --omit=dev

COPY services/payment-service/prisma ./prisma
RUN npx prisma generate

COPY services/payment-service/src ./src
COPY infrastructure/render/start-service.mjs /app/infrastructure/render/start-service.mjs

ENV NODE_ENV=production
EXPOSE 3005

USER node

# Apply committed migrations, then start the API
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
