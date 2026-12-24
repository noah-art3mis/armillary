FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build:local && npm prune --omit=dev

FROM node:24-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates poppler-utils gosu && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app ./
FROM runtime AS local
ENV NODE_ENV=production HOME=/home/node ARMILLARY_PORT=3000
RUN install -d -m 0700 -o node -g node /home/node/.armillary
USER node
CMD ["node", "local/start.ts", "--container"]

FROM runtime AS hosted
ENV NODE_ENV=production ARMILLARY_DATA_DIR=/var/data/armillary
CMD ["sh", "-c", "install -d -m 0700 -o node -g node \"$ARMILLARY_DATA_DIR\" && exec gosu node node hosted/start.ts"]
