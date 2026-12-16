FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app/services/tutorial-service

COPY services/tutorial-service/package*.json ./
RUN npm ci --omit=dev

COPY services/tutorial-service/prisma ./prisma
RUN npx prisma generate

COPY services/tutorial-service/src ./src
COPY infrastructure/render/start-service.mjs /app/infrastructure/render/start-service.mjs
ENV NODE_ENV=production
EXPOSE 3006
USER node
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
