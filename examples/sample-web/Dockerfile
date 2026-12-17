# syntax=docker/dockerfile:1
#
# Image of the sample app: ghcr.io/oathid/sample-web. The quickstart stack
# of oathid/oathid (the release asset compose.yaml) uses this image. It is for
# development only. The sample app is a member of the Yarn workspace at the
# root of this repository (record 0017). Thus the build context is the root of
# the repository:
#
#   docker build -f examples/sample-web/Dockerfile -t oathid-sample:dev .
#
# The release workflow builds the app first, and gives the files as the named
# build context "build". That context replaces the build stage below.

ARG NODE_VERSION=26
ARG CADDY_VERSION=2.11

# The build output is static files. The build stage runs on the platform of
# the builder, also for an image of a different platform.
FROM --platform=$BUILDPLATFORM node:${NODE_VERSION}-alpine AS build
WORKDIR /src
COPY . .
# .yarnrc.yml gives the Yarn release (yarnPath). No global Yarn is necessary.
ENV OATHID_SKIP_HOOKS=1
RUN --mount=type=cache,target=/root/.yarn/berry/cache \
    yarn_js="$(sed -n 's/^yarnPath:[[:space:]]*//p' .yarnrc.yml)" \
 && node "$yarn_js" install --immutable \
 && node "$yarn_js" workspace @oathid/sample-web build

FROM caddy:${CADDY_VERSION}-alpine
ARG VERSION=dev
LABEL org.opencontainers.image.title="oathid-sample-web" \
      org.opencontainers.image.description="OathID sample web app, for development only. It signs in with OpenID Connect (authorization code with PKCE)." \
      org.opencontainers.image.source="https://github.com/oathid/sdk-node" \
      org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.version="${VERSION}"
COPY examples/sample-web/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/examples/sample-web/dist /srv
USER 1000:1000
ENV XDG_DATA_HOME=/tmp/caddy-data XDG_CONFIG_HOME=/tmp/caddy-config
EXPOSE 3001
# OATHID_ISSUER and OATHID_CLIENT_ID give /config.json (Caddyfile).
HEALTHCHECK --interval=5s --timeout=3s --start-period=10s --retries=20 \
  CMD wget -q -O /dev/null http://127.0.0.1:3001/config.json || exit 1
