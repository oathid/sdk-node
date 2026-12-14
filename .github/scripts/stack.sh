#!/bin/sh
# CI: starts the test stack in the background, and waits for it in a later
# step. Thus the pull and the build of the images occur at the same time as
# the install of the test tools.
#
#   .github/scripts/stack.sh start   Starts "docker compose up --build --wait"
#                                    in the background, and returns at once.
#   .github/scripts/stack.sh wait    Waits until that command ends. Writes its
#                                    output, and exits with its exit status.
#
# The files are in $RUNNER_TEMP/oathid-stack (or /tmp/oathid-stack).
set -eu
root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
cd "$root"
dir="${RUNNER_TEMP:-/tmp}/oathid-stack"
compose="docker compose -f deploy/compose.yaml"

case "${1:-}" in
  start)
    # One start for each job: a second start must not remove the files of a
    # start that still runs.
    if [ -f "$dir/log" ] && [ ! -f "$dir/status" ]; then
      echo "stack.sh: a start of the stack still runs. Run \"stack.sh wait\" first." >&2
      exit 1
    fi
    rm -rf "$dir"
    mkdir -p "$dir"
    # The background shell must not keep the output of the step open, thus
    # all its output goes to the log file. The exit status goes to a
    # temporary file first, thus "wait" never reads a half-written file.
    (
      status=0
      # shellcheck disable=SC2086 # $compose is a command with its arguments.
      $compose up --build --detach --wait --wait-timeout 300 || status=$?
      echo "$status" > "$dir/status.tmp"
      mv "$dir/status.tmp" "$dir/status"
    ) > "$dir/log" 2>&1 < /dev/null &
    echo "The test stack starts in the background (process $!). Log: $dir/log"
    ;;
  wait)
    if [ ! -f "$dir/log" ]; then
      echo "stack.sh: the stack did not start. Run \"stack.sh start\" first." >&2
      exit 1
    fi
    # The limit is more than the --wait-timeout of the start command, because
    # the pull and the build occur before that timeout starts.
    limit=900
    waited=0
    while [ ! -f "$dir/status" ]; do
      if [ "$waited" -ge "$limit" ]; then
        cat "$dir/log"
        echo "stack.sh: the stack did not start in $limit seconds." >&2
        exit 1
      fi
      sleep 2
      waited=$((waited + 2))
    done
    cat "$dir/log"
    status=$(cat "$dir/status")
    echo "stack.sh: docker compose up ended with the exit status $status."
    exit "$status"
    ;;
  *)
    echo "usage: stack.sh start|wait" >&2
    exit 2
    ;;
esac
