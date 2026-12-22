FROM node:20-alpine AS builder
WORKDIR /repo

COPY packages/shared-messaging/package*.json ./packages/shared-messaging/
COPY packages/shared-messaging/tsconfig.json ./packages/shared-messaging/
COPY packages/shared-messaging/src ./packages/shared-messaging/src
RUN cd packages/shared-messaging && npm install && npm run build

COPY services/catalog-pricing-service/package*.json ./services/catalog-pricing-service/
COPY services/catalog-pricing-service/prisma ./services/catalog-pricing-service/prisma/
RUN cd services/catalog-pricing-service && npm install

COPY services/catalog-pricing-service/tsconfig.json ./services/catalog-pricing-service/
COPY services/catalog-pricing-service/src ./services/catalog-pricing-service/src
RUN cd services/catalog-pricing-service && npm run build

FROM node:20-alpine AS runner
WORKDIR /repo/services/catalog-pricing-service
ENV NODE_ENV=production

COPY --from=builder /repo/packages/shared-messaging/package.json /repo/packages/shared-messaging/package.json
COPY --from=builder /repo/packages/shared-messaging/dist /repo/packages/shared-messaging/dist
RUN cd /repo/packages/shared-messaging && npm install --omit=dev --no-package-lock

COPY services/catalog-pricing-service/package.json ./package.json
COPY services/catalog-pricing-service/prisma ./prisma/
RUN npm install --omit=dev --no-package-lock && npx prisma generate
COPY --from=builder /repo/services/catalog-pricing-service/dist ./dist

USER node
EXPOSE 4003
CMD ["node", "dist/server.js"]
