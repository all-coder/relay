FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY node.mjs ./node.mjs
COPY ledger.mjs ./ledger.mjs
RUN mkdir -p /data && chown node:node /data
USER node
CMD ["node", "node.mjs"]
