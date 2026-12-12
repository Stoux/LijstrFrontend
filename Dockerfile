# syntax=docker/dockerfile:1

FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable pnpm
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm install --frozen-lockfile
COPY . .
# empty = Sentry off
ARG LIJSTR_SENTRY_DSN_WEB=""
RUN LIJSTR_SENTRY_DSN_WEB="$LIJSTR_SENTRY_DSN_WEB" pnpm build

FROM nginx:1.30-alpine
ENV LIJSTR_API_UPSTREAM=backend:8090 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/lijstr-web/browser /usr/share/nginx/html
EXPOSE 80
