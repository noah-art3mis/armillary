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

FROM build AS public-index
ADD --checksum=sha256:1e90fe8b67af22d0f756a7f831b6a2f66072b5d0d66fb1172f3bda1e748201db https://raw.githubusercontent.com/jghm-f/FACTCK.BR/57e25d742ea14cb912069d3f6e9a0333477bc9c3/FACTCKBR.tsv /tmp/FACTCKBR.tsv
RUN node local/factck.ts /tmp/FACTCKBR.tsv /app/public-checks.sqlite

FROM runtime AS hosted
COPY --from=public-index /app/public-checks.sqlite /app/public-checks.sqlite
ENV ARMILLARY_CLAIM_INDEX=/app/public-checks.sqlite
ENV NODE_ENV=production ARMILLARY_DATA_DIR=/var/data/armillary
CMD ["sh", "-c", "install -d -m 0700 -o node -g node \"$ARMILLARY_DATA_DIR\" && exec gosu node node hosted/start.ts"]
