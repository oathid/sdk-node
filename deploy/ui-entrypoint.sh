#!/bin/sh
# Entry point of the images account-ui and admin-ui. It changes the value of
# OATHID_UI_TRUSTED_PROXIES to the form of the Caddyfile, then it starts the
# command of the image (Caddy).
#
# OATHID_UI_TRUSTED_PROXIES is a list of CIDR ranges or addresses, with spaces
# or commas between them. These are the load balancers in front of the image.
# Caddy keeps X-Forwarded-For only from these peers. Empty (the default): Caddy
# trusts no peer. The Caddyfile must have one range in each token, thus this
# script changes the commas to spaces.
#
# The script refuses a value with other characters, and a range with the prefix
# length 0 (all addresses). Then the container stops before Caddy starts.
set -eu
# No file name expansion: the words of the value are not patterns.
set -f

ranges=""
for range in $(printf '%s' "${OATHID_UI_TRUSTED_PROXIES:-}" | tr ',' ' '); do
	case "$range" in
	*[!0-9A-Fa-f.:/]*)
		echo "OATHID_UI_TRUSTED_PROXIES: \"$range\" is not a CIDR range or an address." >&2
		exit 1
		;;
	*/0)
		echo "OATHID_UI_TRUSTED_PROXIES: \"$range\" contains all addresses. Then each client can set its address. Give the ranges of the load balancers only." >&2
		exit 1
		;;
	esac
	ranges="$ranges $range"
done
OATHID_UI_TRUSTED_PROXIES="${ranges# }"
export OATHID_UI_TRUSTED_PROXIES

exec "$@"
