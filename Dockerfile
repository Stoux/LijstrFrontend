# syntax=docker/dockerfile:1

FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable pnpm
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN COREPACK_ENABLE_DOWNLOAD_PROMPT=0 pnpm install --frozen-lockfile
COPY . .
# empty = Sentry off; empty VAPID key = ask the backend (`/push/key`)
ARG LIJSTR_SENTRY_DSN_WEB=""
ARG LIJSTR_VAPID_PUBLIC=""
RUN LIJSTR_SENTRY_DSN_WEB="$LIJSTR_SENTRY_DSN_WEB" LIJSTR_VAPID_PUBLIC="$LIJSTR_VAPID_PUBLIC" pnpm build

FROM nginx:1.30-alpine
ENV LIJSTR_API_UPSTREAM=backend:8090 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist/lijstr-web/browser /usr/share/nginx/html
EXPOSE 80
