#!/bin/sh
# Tests of .github/scripts/classify-change.sh. Each case runs in a new
# temporary git repository. The script exits with 1 if a case fails.
set -eu

script=$(cd "$(dirname "$0")" && pwd)/classify-change.sh
failures=0
cases=0

setup() {
  repo=$(mktemp -d)
  cd "$repo"
  git init -q -b main
  git config user.name test
  git config user.email test@example.com
  mkdir -p docs/how-to packages/flow/src
  echo "# Readme" >README.md
  echo "export {};" >packages/flow/src/index.ts
  git add -A
  git commit -q -m "chore: start"
  base=$(git rev-parse HEAD)
}

change() {
  for file in "$@"; do
    mkdir -p "$(dirname "$file")"
    echo "change" >>"$file"
  done
  git add -A
  git commit -q -m "change"
}

# release <tag> commits a change of CHANGELOG.md and tags that commit, as the
# release workflow does.
release() {
  change CHANGELOG.md
  git tag -a "$1" -m "release $1"
}

# merge <branch> <file>... changes the files on a new branch. Then it merges
# the branch into main with a merge commit, as a pull request does.
merge() {
  branch=$1
  shift
  git switch -q -c "$branch"
  change "$@"
  git switch -q main
  git merge -q --no-ff -m "Merge $branch" "$branch"
}

# move <from> <to> moves a file with git mv and commits the change.
move() {
  mkdir -p "$(dirname "$2")"
  git mv "$1" "$2"
  git commit -q -m "move"
}

expect() {
  cases=$((cases + 1))
  got=$("$script" "$1" "$2" "$3")
  if [ "$got" != "$4" ]; then
    echo "FAIL: $5: expected $4, got $got"
    failures=$((failures + 1))
  fi
}

setup
change README.md docs/how-to/verify.md CHANGELOG.md test/e2e/README.md
expect pull_request "$base" HEAD "code=false" "Markdown files and docs/ only"

setup
change README.md packages/flow/src/index.ts
expect pull_request "$base" HEAD "code=true" "a Markdown file and a source file"

setup
change .github/workflows/ci.yml
expect push "$base" HEAD "code=true" "a workflow file"

setup
change docs/diagram.svg
expect push "$base" HEAD "code=false" "a file in docs/ that is not Markdown"

setup
change "packages/flow/src/notes.md.ts"
expect push "$base" HEAD "code=true" "a file that only contains .md in its name"

setup
move packages/flow/src/index.ts docs/index.md
expect push "$base" HEAD "code=true" "a source file that moves to docs/"

setup
change README.md
expect workflow_dispatch "$base" HEAD "code=true" "a manual run"

setup
change README.md
expect push "" HEAD "code=true" "an empty base"
expect push 0000000000000000000000000000000000000000 HEAD "code=true" "an all-zero base"
expect push 1234567890abcdef1234567890abcdef12345678 HEAD "code=true" "a base that git does not know"

setup
expect push "$base" HEAD "code=true" "no changed files"

setup
git switch -q -c feature
change docs/guide.md
feature=$(git rev-parse HEAD)
git switch -q main
change packages/flow/src/index.ts
main=$(git rev-parse HEAD)
expect pull_request "$main" "$feature" "code=false" "a pull request that does not contain a later code commit of main"

# For a push on main, the classifier also examines each commit since the last
# release tag. If a new commit arrives on main during a run, that run makes no
# release. Thus the next docs-only push must release the code commits of that
# run.
setup
release v0.1.0
change packages/flow/src/index.ts
before=$(git rev-parse HEAD)
change README.md
expect push "$before" HEAD "code=true" "a docs-only push after a code commit that has no release"

setup
release v0.1.0
merge feat packages/flow/src/index.ts
before=$(git rev-parse HEAD)
merge docs docs/guide.md
expect push "$before" HEAD "code=true" "a docs-only merge after a code merge that has no release"

setup
release v0.1.0
move packages/flow/src/index.ts docs/index.md
before=$(git rev-parse HEAD)
change README.md
expect push "$before" HEAD "code=true" "a docs-only push after a move of a source file that has no release"

setup
release v0.1.0
change packages/flow/src/index.ts
before=$(git rev-parse HEAD)
release v0.2.0
expect push "$before" HEAD "code=false" "the changelog commit of a release"
before=$(git rev-parse HEAD)
change docs/guide.md README.md
expect push "$before" HEAD "code=false" "a docs-only push with only docs since the last release tag"

setup
git tag -a docs-1 -m "not a release tag"
change packages/flow/src/index.ts
before=$(git rev-parse HEAD)
change README.md
expect push "$before" HEAD "code=false" "a docs-only push with no release tag"

setup
release v0.1.0
change packages/flow/src/index.ts
main=$(git rev-parse HEAD)
git switch -q -c feature
change docs/guide.md
expect pull_request "$main" HEAD "code=false" "a docs-only pull request after a code commit of main that has no release"

if [ "$failures" -gt 0 ]; then
  echo "$failures of $cases cases failed."
  exit 1
fi
echo "All $cases cases passed."
