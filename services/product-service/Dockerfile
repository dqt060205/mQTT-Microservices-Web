FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app/services/product-service

COPY services/product-service/package*.json ./
RUN npm install --omit=dev

COPY services/product-service/prisma ./prisma
RUN npx prisma generate

COPY services/product-service/src ./src
COPY infrastructure/render/start-service.mjs /app/infrastructure/render/start-service.mjs
ENV NODE_ENV=production
EXPOSE 3002
USER node
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
