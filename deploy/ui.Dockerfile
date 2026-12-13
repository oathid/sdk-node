# syntax=docker/dockerfile:1
#
# Image of the first-party UIs (ghcr.io/oathid/ui). Caddy serves the account
# app on :8000 and the admin app on :8001, and sends the API paths to oathid.
# The build context is the root of this repository:
#
#   docker build -f deploy/ui.Dockerfile -t oathid-proxy:dev .

ARG NODE_VERSION=26
ARG CADDY_VERSION=2.11

# The build output is static files. The build stage runs on the platform of
# the builder, also for an image of a different platform.
FROM --platform=$BUILDPLATFORM node:${NODE_VERSION}-alpine AS build
WORKDIR /src
COPY . .
# .yarnrc.yml gives the Yarn release (yarnPath). No global Yarn is necessary.
# "yarn build" builds each workspace member in the sequence of its
# dependencies: the packages before the apps.
ENV OATHID_SKIP_HOOKS=1
RUN --mount=type=cache,target=/root/.yarn/berry/cache \
    yarn_js="$(sed -n 's/^yarnPath:[[:space:]]*//p' .yarnrc.yml)" \
 && node "$yarn_js" install --immutable \
 && node "$yarn_js" build

FROM caddy:${CADDY_VERSION}-alpine
ARG VERSION=dev
LABEL org.opencontainers.image.title="oathid-ui" \
      org.opencontainers.image.description="OathId first-party UIs: the account app and the admin app" \
      org.opencontainers.image.source="https://github.com/oathid/sdk-node" \
      org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.version="${VERSION}"
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/apps/account/dist /srv/account
COPY --from=build /src/apps/admin/dist /srv/admin
# Caddy does not need root to listen on ports more than 1024.
USER 1000:1000
ENV XDG_DATA_HOME=/tmp/caddy-data XDG_CONFIG_HOME=/tmp/caddy-config
EXPOSE 8000 8001
HEALTHCHECK --interval=5s --timeout=3s --start-period=10s --retries=30 \
  CMD wget -q -O /dev/null http://127.0.0.1:8000/health/ready || exit 1
