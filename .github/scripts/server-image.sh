#!/bin/sh
# CI: examines the images of the test stack, with the variables of the
# environment, as "docker compose up" uses them. The script stops with an error
# if one of these rules is not true:
#
#   1. No image of the stack uses the tag "latest". An image without a tag and
#      without a digest also uses "latest".
#   2. The services migrate and oathid use the same server image.
#   3. The server image has an exact version tag (X.Y.Z) and a digest
#      (@sha256:...). Thus a new server release does not change the image of CI.
#
#   .github/scripts/server-image.sh [--registry] [COMPOSE_FILE]
#
#   --registry     Also compares the digest with the digest of the version tag
#                  in the registry. Access to the registry is necessary.
#   COMPOSE_FILE   The default is deploy/compose.yaml.
#
# Docker compose and jq are necessary. The script writes the server image.
set -eu

registry=false
if [ "${1:-}" = "--registry" ]; then
  registry=true
  shift
fi
if [ "$#" -gt 1 ]; then
  echo "usage: server-image.sh [--registry] [COMPOSE_FILE]" >&2
  exit 2
fi
file=${1:-deploy/compose.yaml}

config=$(docker compose -f "$file" config --format json)
errors=0

# Rule 1. Each line is "<service> <image>". A service that the stack builds
# and that has no image name has no line.
services=$(printf '%s\n' "$config" |
  jq -r '.services | to_entries[] | select(.value.image != null) | "\(.key) \(.value.image)"')
while read -r service image; do
  [ -n "$service" ] || continue
  name=${image%%@*}
  last=${name##*/}
  case $last in
    *:*) tag=${last##*:} ;;
    *) tag="" ;;
  esac
  if [ "$tag" = "latest" ] || { [ -z "$tag" ] && [ "$name" = "$image" ]; }; then
    echo "server-image.sh: the service $service uses the tag latest: $image" >&2
    errors=$((errors + 1))
  fi
done <<EOF
$services
EOF

# Rules 2 and 3.
migrate=$(printf '%s\n' "$config" | jq -r '.services.migrate.image // ""')
server=$(printf '%s\n' "$config" | jq -r '.services.oathid.image // ""')
if [ -z "$server" ] || [ "$migrate" != "$server" ]; then
  echo "server-image.sh: the services migrate and oathid must use the same server image." >&2
  echo "  migrate: ${migrate:-(none)}" >&2
  echo "  oathid:  ${server:-(none)}" >&2
  errors=$((errors + 1))
elif ! printf '%s\n' "$server" | grep -Eq '^[^@]+:[0-9]+\.[0-9]+\.[0-9]+@sha256:[0-9a-f]{64}$'; then
  echo "server-image.sh: the server image must have a version tag X.Y.Z and a digest: $server" >&2
  errors=$((errors + 1))
fi

if [ "$errors" -gt 0 ]; then
  exit 1
fi

if [ "$registry" = true ]; then
  current=$(docker buildx imagetools inspect "${server%@*}" --format '{{.Manifest.Digest}}')
  if [ "$current" != "${server#*@}" ]; then
    echo "server-image.sh: the registry gives the digest $current for ${server%@*}, not ${server#*@}." >&2
    exit 1
  fi
fi

echo "The server image of the test stack: $server"
