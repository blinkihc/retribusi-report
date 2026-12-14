# Optional packaging of the same npm release. No database or secrets in this image.
FROM node:22.24.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npm run test:unit && npm run build:release

FROM node:22.24.0-bookworm-slim
WORKDIR /app
COPY --from=build /app/build/runtime/ ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && mkdir -m 700 /sisretda-private && chown node:node /sisretda-private
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5000 SISRETDA_STORAGE=/sisretda-private
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--import", "tsx", "server/index.ts"]
