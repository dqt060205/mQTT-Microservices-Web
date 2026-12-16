FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app/services/cart-service

COPY services/cart-service/package*.json ./
RUN npm install --omit=dev

COPY services/cart-service/prisma ./prisma
RUN npx prisma generate

COPY services/cart-service/src ./src
COPY infrastructure/render/start-service.mjs /app/infrastructure/render/start-service.mjs
ENV NODE_ENV=production
EXPOSE 3003
USER node
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
