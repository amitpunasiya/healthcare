FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY init-buckets.mjs ./

USER node

CMD ["node", "init-buckets.mjs"]
