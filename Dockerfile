FROM node:24-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@11.25.0
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
ARG VITE_API_URL=
ARG VITE_WEB_URL=/
# The proxy serves the admin under /admin/ (deploy/proxy.conf); its routes and assets live there.
ARG VITE_ADMIN_BASE=/admin/
ENV VITE_API_URL=$VITE_API_URL VITE_WEB_URL=$VITE_WEB_URL VITE_ADMIN_BASE=$VITE_ADMIN_BASE NEXT_TELEMETRY_DISABLED=1
RUN pnpm install --frozen-lockfile && pnpm db:generate && pnpm build

FROM node:24-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@11.25.0
WORKDIR /app
COPY --from=build --chown=node:node /app /app
RUN mkdir -p /data/uploads && chown node:node /data/uploads
USER node
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
CMD ["pnpm", "--filter", "@silver/api", "start"]

FROM nginx:1.28-alpine AS admin
COPY --from=build /app/apps/admin/dist /usr/share/nginx/html
COPY deploy/admin.conf /etc/nginx/conf.d/default.conf
