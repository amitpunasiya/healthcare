FROM node:20-alpine AS builder
WORKDIR /repo

COPY packages/shared-messaging/package*.json ./packages/shared-messaging/
COPY packages/shared-messaging/tsconfig.json ./packages/shared-messaging/
COPY packages/shared-messaging/src ./packages/shared-messaging/src
RUN cd packages/shared-messaging && npm install && npm run build

COPY services/compliance-support-service/package*.json ./services/compliance-support-service/
COPY services/compliance-support-service/prisma ./services/compliance-support-service/prisma/
RUN cd services/compliance-support-service && npm install

COPY services/compliance-support-service/tsconfig.json ./services/compliance-support-service/
COPY services/compliance-support-service/src ./services/compliance-support-service/src
RUN cd services/compliance-support-service && npm run build

FROM node:20-alpine AS runner
WORKDIR /repo/services/compliance-support-service
ENV NODE_ENV=production

COPY --from=builder /repo/packages/shared-messaging/package.json /repo/packages/shared-messaging/package.json
COPY --from=builder /repo/packages/shared-messaging/dist /repo/packages/shared-messaging/dist
RUN cd /repo/packages/shared-messaging && npm install --omit=dev --no-package-lock

COPY services/compliance-support-service/package.json ./package.json
COPY services/compliance-support-service/prisma ./prisma/
RUN npm install --omit=dev --no-package-lock && npx prisma generate
COPY --from=builder /repo/services/compliance-support-service/dist ./dist

USER node
EXPOSE 4008
CMD ["node", "dist/server.js"]
