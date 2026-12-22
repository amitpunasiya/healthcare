FROM node:20-alpine AS builder
WORKDIR /repo

COPY packages/shared-messaging/package*.json ./packages/shared-messaging/
COPY packages/shared-messaging/tsconfig.json ./packages/shared-messaging/
COPY packages/shared-messaging/src ./packages/shared-messaging/src
RUN cd packages/shared-messaging && npm install && npm run build

COPY services/booking-dispatch-service/package*.json ./services/booking-dispatch-service/
COPY services/booking-dispatch-service/prisma ./services/booking-dispatch-service/prisma/
RUN cd services/booking-dispatch-service && npm install

COPY services/booking-dispatch-service/tsconfig.json ./services/booking-dispatch-service/
COPY services/booking-dispatch-service/src ./services/booking-dispatch-service/src
RUN cd services/booking-dispatch-service && npm run build

FROM node:20-alpine AS runner
WORKDIR /repo/services/booking-dispatch-service
ENV NODE_ENV=production

COPY --from=builder /repo/packages/shared-messaging/package.json /repo/packages/shared-messaging/package.json
COPY --from=builder /repo/packages/shared-messaging/dist /repo/packages/shared-messaging/dist
RUN cd /repo/packages/shared-messaging && npm install --omit=dev --no-package-lock

COPY services/booking-dispatch-service/package.json ./package.json
COPY services/booking-dispatch-service/prisma ./prisma/
RUN npm install --omit=dev --no-package-lock && npx prisma generate
COPY --from=builder /repo/services/booking-dispatch-service/dist ./dist

USER node
EXPOSE 4004
CMD ["node", "dist/server.js"]
