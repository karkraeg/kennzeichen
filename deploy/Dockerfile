FROM node:22-bookworm-slim AS bau
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
ENV NODE_ENV=production PORT=3000 DB_PFAD=/var/lib/kennzeichen/kennzeichen.sqlite
WORKDIR /app
COPY --from=bau /app/node_modules node_modules
COPY --from=bau /app/build build
COPY --from=bau /app/package.json package.json
COPY --from=bau /app/scripts/konto.mjs scripts/konto.mjs
RUN mkdir -p /var/lib/kennzeichen && chown node:node /var/lib/kennzeichen
USER node
VOLUME /var/lib/kennzeichen
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "build"]
