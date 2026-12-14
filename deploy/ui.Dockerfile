# syntax=docker/dockerfile:1
#
# Images of the first-party UIs. Each target is one image:
#
#   account-ui  ghcr.io/oathid/account-ui, for the public edge. Caddy serves the
#               account app on :8000. It sends the API paths /v1, /oauth2,
#               /.well-known and /health to the public listener of oathid
#               (OATHID_PUBLIC_UPSTREAM, default oathid:8080).
#   admin-ui    ghcr.io/oathid/admin-ui, for the private network only. Caddy
#               serves the admin app on :8001. It sends /admin/v1 to the admin
#               listener of oathid (OATHID_ADMIN_UPSTREAM, default oathid:8081).
#
# Behind a load balancer, set OATHID_UI_TRUSTED_PROXIES in the two images (read
# the README, section "Behind a load balancer").
#
# The build context is the root of this repository. Give the target each time:
#
#   docker build -f deploy/ui.Dockerfile --target account-ui -t oathid-account-ui:dev .
#   docker build -f deploy/ui.Dockerfile --target admin-ui -t oathid-admin-ui:dev .

ARG NODE_VERSION=26
ARG CADDY_VERSION=2.11

# The build output is static files. The build stage runs on the platform of
# the builder, also for an image of a different platform. The two targets use
# the same build stage, thus BuildKit builds the apps one time.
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

# The parts that the two images share.
FROM caddy:${CADDY_VERSION}-alpine AS caddy
ARG VERSION=dev
LABEL org.opencontainers.image.source="https://github.com/oathid/sdk-node" \
      org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.version="${VERSION}"
# Caddy does not need root to listen on ports more than 1024.
USER 1000:1000
ENV XDG_DATA_HOME=/tmp/caddy-data XDG_CONFIG_HOME=/tmp/caddy-config
# OATHID_UI_TRUSTED_PROXIES: the load balancers in front of the image (CIDR
# ranges, with spaces or commas between them). Empty: Caddy trusts no peer. The
# entry point examines the value and changes it to the form of the Caddyfile.
ENV OATHID_UI_TRUSTED_PROXIES=""
COPY --chmod=0755 deploy/ui-entrypoint.sh /usr/local/bin/oathid-ui-entrypoint
ENTRYPOINT ["/usr/local/bin/oathid-ui-entrypoint"]
# An ENTRYPOINT removes the CMD of the base image, thus the image sets it again.
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]

FROM caddy AS admin-ui
LABEL org.opencontainers.image.title="oathid-admin-ui" \
      org.opencontainers.image.description="OathID admin app, for the private network only. It sends /admin/v1 to the admin listener of oathid."
COPY deploy/admin-ui.Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/apps/admin/dist /srv/admin
EXPOSE 8001
# The admin app uses hash routes, thus "/" is the full app.
HEALTHCHECK --interval=5s --timeout=3s --start-period=10s --retries=30 \
  CMD wget -q -O /dev/null http://127.0.0.1:8001/ || exit 1

# The last stage is the default target.
FROM caddy AS account-ui
LABEL org.opencontainers.image.title="oathid-account-ui" \
      org.opencontainers.image.description="OathID account app, for the public edge. It sends the API paths to the public listener of oathid."
COPY deploy/account-ui.Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/apps/account/dist /srv/account
EXPOSE 8000
# The image is healthy when Caddy and the public listener of oathid are ready.
HEALTHCHECK --interval=5s --timeout=3s --start-period=10s --retries=30 \
  CMD wget -q -O /dev/null http://127.0.0.1:8000/health/ready || exit 1
