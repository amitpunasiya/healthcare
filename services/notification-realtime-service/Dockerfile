FROM node:20-alpine AS builder
WORKDIR /repo

COPY packages/shared-messaging/package*.json ./packages/shared-messaging/
COPY packages/shared-messaging/tsconfig.json ./packages/shared-messaging/
COPY packages/shared-messaging/src ./packages/shared-messaging/src
RUN cd packages/shared-messaging && npm install && npm run build

COPY services/notification-realtime-service/package*.json ./services/notification-realtime-service/
COPY services/notification-realtime-service/prisma ./services/notification-realtime-service/prisma/
RUN cd services/notification-realtime-service && npm install

COPY services/notification-realtime-service/tsconfig.json ./services/notification-realtime-service/
COPY services/notification-realtime-service/src ./services/notification-realtime-service/src
RUN cd services/notification-realtime-service && npm run build

FROM node:20-alpine AS runner
WORKDIR /repo/services/notification-realtime-service
ENV NODE_ENV=production

COPY --from=builder /repo/packages/shared-messaging/package.json /repo/packages/shared-messaging/package.json
COPY --from=builder /repo/packages/shared-messaging/dist /repo/packages/shared-messaging/dist
RUN cd /repo/packages/shared-messaging && npm install --omit=dev --no-package-lock

COPY services/notification-realtime-service/package.json ./package.json
COPY services/notification-realtime-service/prisma ./prisma/
RUN npm install --omit=dev --no-package-lock && npx prisma generate
COPY --from=builder /repo/services/notification-realtime-service/dist ./dist

USER node
EXPOSE 4007
CMD ["node", "dist/server.js"]
