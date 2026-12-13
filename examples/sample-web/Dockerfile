# syntax=docker/dockerfile:1
#
# Image of the sample app. The sample app is a member of the Yarn workspace
# at the root of this repository (record 0017). Thus the build context is the
# root of the repository:
#
#   docker build -f examples/sample-web/Dockerfile -t oathid-sample:dev .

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
COPY examples/sample-web/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/examples/sample-web/dist /srv
USER 1000:1000
ENV XDG_DATA_HOME=/tmp/caddy-data XDG_CONFIG_HOME=/tmp/caddy-config
EXPOSE 3001
