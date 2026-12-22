FROM node:20-alpine AS builder
WORKDIR /repo

COPY packages/shared-messaging/package*.json ./packages/shared-messaging/
COPY packages/shared-messaging/tsconfig.json ./packages/shared-messaging/
COPY packages/shared-messaging/src ./packages/shared-messaging/src
RUN cd packages/shared-messaging && npm install && npm run build

COPY services/identity-service/package*.json ./services/identity-service/
COPY services/identity-service/prisma ./services/identity-service/prisma/
RUN cd services/identity-service && npm install

COPY services/identity-service/tsconfig.json ./services/identity-service/
COPY services/identity-service/src ./services/identity-service/src
RUN cd services/identity-service && npm run build

FROM node:20-alpine AS runner
WORKDIR /repo/services/identity-service
ENV NODE_ENV=production

COPY --from=builder /repo/packages/shared-messaging/package.json /repo/packages/shared-messaging/package.json
COPY --from=builder /repo/packages/shared-messaging/dist /repo/packages/shared-messaging/dist
RUN cd /repo/packages/shared-messaging && npm install --omit=dev --no-package-lock

COPY services/identity-service/package.json ./package.json
COPY services/identity-service/prisma ./prisma/
RUN npm install --omit=dev --no-package-lock && npx prisma generate
COPY --from=builder /repo/services/identity-service/dist ./dist

USER node
EXPOSE 4001
CMD ["node", "dist/server.js"]
