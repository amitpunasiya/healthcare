FROM node:20-alpine AS builder
WORKDIR /repo

COPY packages/shared-messaging/package*.json ./packages/shared-messaging/
COPY packages/shared-messaging/tsconfig.json ./packages/shared-messaging/
COPY packages/shared-messaging/src ./packages/shared-messaging/src
RUN cd packages/shared-messaging && npm install && npm run build

COPY services/directory-service/package*.json ./services/directory-service/
COPY services/directory-service/prisma ./services/directory-service/prisma/
RUN cd services/directory-service && npm install

COPY services/directory-service/tsconfig.json ./services/directory-service/
COPY services/directory-service/src ./services/directory-service/src
RUN cd services/directory-service && npm run build

FROM node:20-alpine AS runner
WORKDIR /repo/services/directory-service
ENV NODE_ENV=production

COPY --from=builder /repo/packages/shared-messaging/package.json /repo/packages/shared-messaging/package.json
COPY --from=builder /repo/packages/shared-messaging/dist /repo/packages/shared-messaging/dist
RUN cd /repo/packages/shared-messaging && npm install --omit=dev --no-package-lock

COPY services/directory-service/package.json ./package.json
COPY services/directory-service/prisma ./prisma/
RUN npm install --omit=dev --no-package-lock && npx prisma generate
COPY --from=builder /repo/services/directory-service/dist ./dist

USER node
EXPOSE 4002
CMD ["node", "dist/server.js"]
