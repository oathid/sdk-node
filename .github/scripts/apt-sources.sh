#!/bin/sh
# CI: prepares apt before "playwright install --with-deps". Playwright runs
# "apt-get update" and "apt-get install" for the system packages of the
# browsers. These packages come from the Ubuntu archive only.
#
#   1. Removes each source of packages.microsoft.com from sources.list.d. The
#      image of the runner has one. If that server sends an error (for example
#      "403 Forbidden"), "apt-get update" fails and the job stops. No job of
#      this workflow installs a package from it.
#   2. Sets Acquire::Retries to 3 for all apt commands, also for the apt
#      commands of Playwright (the same as "apt-get -o Acquire::Retries=3").
#
# APT_ETC is the apt configuration folder (default /etc/apt). The tests set it.
set -eu

etc=${APT_ETC:-/etc/apt}
sudo=""
if [ ! -w "$etc/sources.list.d" ] || [ ! -w "$etc/apt.conf.d" ]; then
  sudo="sudo"
fi

for file in "$etc"/sources.list.d/*; do
  [ -f "$file" ] || continue
  if grep -q 'packages\.microsoft\.com' "$file"; then
    $sudo rm -f "$file"
    echo "apt-sources.sh: removed $file"
  fi
done

echo 'Acquire::Retries "3";' | $sudo tee "$etc/apt.conf.d/80-retries" >/dev/null
echo "apt-sources.sh: Acquire::Retries is 3"
