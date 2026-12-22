FROM node:20-alpine AS builder
WORKDIR /repo

COPY packages/shared-messaging/package*.json ./packages/shared-messaging/
COPY packages/shared-messaging/tsconfig.json ./packages/shared-messaging/
COPY packages/shared-messaging/src ./packages/shared-messaging/src
RUN cd packages/shared-messaging && npm install && npm run build

COPY services/payment-ledger-service/package*.json ./services/payment-ledger-service/
COPY services/payment-ledger-service/prisma ./services/payment-ledger-service/prisma/
RUN cd services/payment-ledger-service && npm install

COPY services/payment-ledger-service/tsconfig.json ./services/payment-ledger-service/
COPY services/payment-ledger-service/src ./services/payment-ledger-service/src
RUN cd services/payment-ledger-service && npm run build

FROM node:20-alpine AS runner
WORKDIR /repo/services/payment-ledger-service
ENV NODE_ENV=production

COPY --from=builder /repo/packages/shared-messaging/package.json /repo/packages/shared-messaging/package.json
COPY --from=builder /repo/packages/shared-messaging/dist /repo/packages/shared-messaging/dist
RUN cd /repo/packages/shared-messaging && npm install --omit=dev --no-package-lock

COPY services/payment-ledger-service/package.json ./package.json
COPY services/payment-ledger-service/prisma ./prisma/
RUN npm install --omit=dev --no-package-lock && npx prisma generate
COPY --from=builder /repo/services/payment-ledger-service/dist ./dist

USER node
EXPOSE 4005
CMD ["node", "dist/server.js"]
