FROM node:20-alpine AS builder
WORKDIR /repo

COPY packages/shared-messaging/package*.json ./packages/shared-messaging/
COPY packages/shared-messaging/tsconfig.json ./packages/shared-messaging/
COPY packages/shared-messaging/src ./packages/shared-messaging/src
RUN cd packages/shared-messaging && npm install && npm run build

COPY services/media-document-service/package*.json ./services/media-document-service/
COPY services/media-document-service/prisma ./services/media-document-service/prisma/
RUN cd services/media-document-service && npm install

COPY services/media-document-service/tsconfig.json ./services/media-document-service/
COPY services/media-document-service/src ./services/media-document-service/src
RUN cd services/media-document-service && npm run build

FROM node:20-alpine AS runner
WORKDIR /repo/services/media-document-service
ENV NODE_ENV=production

COPY --from=builder /repo/packages/shared-messaging/package.json /repo/packages/shared-messaging/package.json
COPY --from=builder /repo/packages/shared-messaging/dist /repo/packages/shared-messaging/dist
RUN cd /repo/packages/shared-messaging && npm install --omit=dev --no-package-lock

COPY services/media-document-service/package.json ./package.json
COPY services/media-document-service/prisma ./prisma/
RUN npm install --omit=dev --no-package-lock && npx prisma generate
COPY --from=builder /repo/services/media-document-service/dist ./dist

USER node
EXPOSE 4006
CMD ["node", "dist/server.js"]
