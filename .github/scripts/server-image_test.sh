#!/bin/sh
# Tests of .github/scripts/server-image.sh. The tests use deploy/compose.yaml
# and small compose files in a temporary directory. Docker compose and jq are
# necessary. A Docker daemon and a registry are not necessary. The script exits
# with 1 if a case does not pass.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
script=$here/server-image.sh
stack=$(cd "$here/../.." && pwd)/deploy/compose.yaml
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
failures=0
cases=0

digest=sha256:8c31dcce464f4282a30f06f11b86fe3bc5288e460fe1eb70852159db99fcb5c6
exact=ghcr.io/oathid/oathid:0.25.0@$digest

# expect EXPECTED_STATUS DESCRIPTION FILE [SERVER_IMAGE]
# Runs the script on FILE. With SERVER_IMAGE, the script gets that value in
# OATHID_SERVER_IMAGE. Without SERVER_IMAGE, the variable is not set.
expect() {
  cases=$((cases + 1))
  got=0
  if [ "$#" -ge 4 ]; then
    OATHID_SERVER_IMAGE=$4 "$script" "$3" >/dev/null 2>&1 || got=$?
  else
    env -u OATHID_SERVER_IMAGE "$script" "$3" >/dev/null 2>&1 || got=$?
  fi
  if [ "$got" != "$1" ]; then
    echo "FAIL: $2: expected exit status $1, got $got"
    failures=$((failures + 1))
  fi
}

# fixture NAME MIGRATE_IMAGE SERVER_IMAGE [OTHER_IMAGE]
# Writes a compose file with the services migrate and oathid. With OTHER_IMAGE,
# the file also has the service other. For an empty image, the service has a
# build context and no image.
fixture() {
  {
    echo "name: server-image-test"
    echo "services:"
    echo "  migrate:"
    if [ -n "$2" ]; then echo "    image: \"$2\""; else echo "    build: ."; fi
    echo "  oathid:"
    if [ -n "$3" ]; then echo "    image: \"$3\""; else echo "    build: ."; fi
    if [ "$#" -ge 4 ]; then
      echo "  other:"
      echo "    image: \"$4\""
    fi
  } > "$tmp/$1.yaml"
  echo "$tmp/$1.yaml"
}

# The test stack of this repository.
expect 0 "deploy/compose.yaml" "$stack"
expect 0 "an earlier exact release in OATHID_SERVER_IMAGE" "$stack" "ghcr.io/oathid/oathid:0.24.1@$digest"
expect 1 "the tag latest in OATHID_SERVER_IMAGE" "$stack" "ghcr.io/oathid/oathid:latest"
expect 1 "the tag latest with a digest in OATHID_SERVER_IMAGE" "$stack" "ghcr.io/oathid/oathid:latest@$digest"
expect 1 "no tag in OATHID_SERVER_IMAGE" "$stack" "ghcr.io/oathid/oathid"
expect 1 "a version tag without a digest" "$stack" "ghcr.io/oathid/oathid:0.25.0"
expect 1 "a digest without a version tag" "$stack" "ghcr.io/oathid/oathid@$digest"
expect 1 "a version tag that is not exact" "$stack" "ghcr.io/oathid/oathid:0.25@$digest"

# Small compose files.
expect 0 "the same exact image in migrate and oathid" "$(fixture same "$exact" "$exact")"
expect 1 "different images in migrate and oathid" \
  "$(fixture different "ghcr.io/oathid/oathid:0.24.1@$digest" "$exact")"
expect 1 "no image in the service oathid" "$(fixture no-server "$exact" "")"
expect 1 "no image in the services migrate and oathid" "$(fixture no-images "" "")"
expect 0 "an exact pre-release version" \
  "$(fixture pre-release "ghcr.io/oathid/oathid:1.0.0-rc.1@$digest" "ghcr.io/oathid/oathid:1.0.0-rc.1@$digest")"
expect 1 "an other image with the tag latest" "$(fixture other-latest "$exact" "$exact" postgres:latest)"
expect 1 "an other image without a tag" "$(fixture other-no-tag "$exact" "$exact" postgres)"
expect 1 "an other image without a tag, in a registry with a port" \
  "$(fixture other-port "$exact" "$exact" localhost:5000/postgres)"
expect 0 "an other image with a tag, in a registry with a port" \
  "$(fixture other-port-tag "$exact" "$exact" localhost:5000/postgres:17)"
expect 0 "an other image with a digest and no tag" "$(fixture other-digest "$exact" "$exact" "postgres@$digest")"
expect 0 "a server image in a registry with a port" \
  "$(fixture server-port "localhost:5000/oathid:1.2.3@$digest" "localhost:5000/oathid:1.2.3@$digest")"

if [ "$failures" -gt 0 ]; then
  echo "$failures of $cases cases failed."
  exit 1
fi
echo "All $cases cases passed."
