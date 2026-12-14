#!/bin/sh
# Tests of .github/scripts/apt-sources.sh. Each case runs on a new temporary
# apt folder (APT_ETC). The script exits with 1 if a case fails.
set -eu

script=$(cd "$(dirname "$0")" && pwd)/apt-sources.sh
failures=0
cases=0

fail() {
  echo "FAIL: $1"
  failures=$((failures + 1))
}

setup() {
  cases=$((cases + 1))
  etc=$(mktemp -d)
  mkdir -p "$etc/sources.list.d" "$etc/apt.conf.d"
}

# Case 1: the sources of the runner image. The Microsoft sources go, the
# Ubuntu sources stay, and the retries are set.
setup
echo "deb [arch=amd64,armhf,arm64] https://packages.microsoft.com/ubuntu/24.04/prod noble main" \
  >"$etc/sources.list.d/microsoft-prod.list"
printf 'Types: deb\nURIs: https://packages.microsoft.com/repos/azure-cli/\nSuites: noble\nComponents: main\n' \
  >"$etc/sources.list.d/azure-cli.sources"
printf 'Types: deb\nURIs: http://archive.ubuntu.com/ubuntu/\nSuites: noble noble-updates\nComponents: main universe\n' \
  >"$etc/sources.list.d/ubuntu.sources"
APT_ETC="$etc" "$script" >/dev/null || fail "the runner sources: exit status $?"
[ ! -e "$etc/sources.list.d/microsoft-prod.list" ] || fail "the runner sources: microsoft-prod.list stays"
[ ! -e "$etc/sources.list.d/azure-cli.sources" ] || fail "the runner sources: azure-cli.sources stays"
[ -f "$etc/sources.list.d/ubuntu.sources" ] || fail "the runner sources: ubuntu.sources is removed"
grep -qx 'Acquire::Retries "3";' "$etc/apt.conf.d/80-retries" || fail "the runner sources: no retries"
rm -rf "$etc"

# Case 2: no file in sources.list.d. The script sets the retries and does
# not stop on the empty folder.
setup
APT_ETC="$etc" "$script" >/dev/null || fail "an empty sources.list.d: exit status $?"
grep -qx 'Acquire::Retries "3";' "$etc/apt.conf.d/80-retries" || fail "an empty sources.list.d: no retries"
rm -rf "$etc"

# Case 3: a second run gives the same result.
setup
echo "deb https://packages.microsoft.com/ubuntu/24.04/prod noble main" >"$etc/sources.list.d/microsoft-prod.list"
APT_ETC="$etc" "$script" >/dev/null || fail "a second run: first run, exit status $?"
APT_ETC="$etc" "$script" >/dev/null || fail "a second run: second run, exit status $?"
[ ! -e "$etc/sources.list.d/microsoft-prod.list" ] || fail "a second run: microsoft-prod.list stays"
[ "$(grep -c Acquire::Retries "$etc/apt.conf.d/80-retries")" = 1 ] || fail "a second run: more than one retries line"
rm -rf "$etc"

if [ "$failures" -gt 0 ]; then
  echo "$failures of $cases cases failed."
  exit 1
fi
echo "All $cases cases passed."
