#!/bin/sh
# Tests of .github/scripts/classify-change.sh. Each case runs in a new
# temporary git repository. The script exits with 1 if a case fails.
set -eu

script=$(cd "$(dirname "$0")" && pwd)/classify-change.sh
failures=0
cases=0
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT

setup() {
  repo=$(mktemp -d "$root/repo.XXXXXX")
  cd "$repo"
  git init -q -b main
  git config user.name test
  git config user.email test@example.com
  mkdir -p docs/how-to packages/flow/src
  echo "# Readme" >README.md
  echo "export {};" >packages/flow/src/index.ts
  git add -A
  git commit -q -m "chore: start"
  git tag -a v0.1.0 -m "release v0.1.0"
  base=$(git rev-parse HEAD)
}

# commit <message> <file>... changes the files and commits them with the
# message. "\n" in the message starts a new line.
commit() {
  message=$1
  shift
  for file in "$@"; do
    mkdir -p "$(dirname "$file")"
    echo "change" >>"$file"
  done
  git add -A
  printf '%b\n' "$message" | git commit -q -F -
}

# change <file>... commits the files with a type that makes no release.
change() {
  commit "chore: change" "$@"
}

# release <tag> commits a change of CHANGELOG.md and tags that commit, as the
# release workflow does.
release() {
  commit "docs(changelog): release $1" CHANGELOG.md
  git tag -a "$1" -m "release $1"
}

# merge <branch> <message> <file>... commits the files on a new branch. Then it
# merges the branch into main with a merge commit, as a pull request does.
merge() {
  branch=$1
  shift
  git switch -q -c "$branch"
  commit "$@"
  git switch -q main
  git merge -q --no-ff -m "Merge $branch" "$branch"
}

# move <message> <from> <to> moves a file with git mv and commits the change.
move() {
  mkdir -p "$(dirname "$3")"
  git mv "$2" "$3"
  git commit -q -m "$1"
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
move "chore: move" packages/flow/src/index.ts docs/index.md
expect push "$base" HEAD "code=true" "a source file that moves to docs/"

setup
change packages/flow/README.md
expect pull_request "$base" HEAD "code=true" "the README of an npm package"

setup
change README.md
expect workflow_dispatch "$base" HEAD "code=true" "a manual run"

setup
change README.md
expect push "" HEAD "code=true" "an empty base"
expect push 0000000000000000000000000000000000000000 HEAD "code=true" "an all-zero base"
expect push 1234567890abcdef1234567890abcdef12345678 HEAD "code=true" "a base that git does not know"

setup
git switch -q -c other
change docs/other.md
other=$(git rev-parse HEAD)
git switch -q main
change README.md
expect push "$other" HEAD "code=true" "a push with a base that is not an ancestor of the head"

setup
expect pull_request "$base" HEAD "code=true" "a pull request with no changed files"
expect push "$base" HEAD "code=false" "a push with no changed files and no release"

setup
git switch -q -c feature
change docs/guide.md
feature=$(git rev-parse HEAD)
git switch -q main
change packages/flow/src/index.ts
main=$(git rev-parse HEAD)
expect pull_request "$main" "$feature" "code=false" "a pull request that does not contain a later code commit of main"

# For a docs-only push on main, the classifier runs next-release.ts on the
# head, as the release job does. A version gives "code=true". For example, a
# feat pull request merges, and a new commit arrives on main during its run.
# Thus that run makes no release. Then a docs-only pull request merges. Its
# push must release the feat commit.
setup
commit "feat: add a step" packages/flow/src/index.ts
before=$(git rev-parse HEAD)
change README.md
expect push "$before" HEAD "code=true" "a docs-only push after a feat commit that has no release"
head=$(git rev-parse HEAD)
git switch -q --detach v0.1.0
expect push "$before" "$head" "code=true" "the same push with a checkout of a different commit"

setup
merge feature "feat: add a step" packages/flow/src/index.ts
before=$(git rev-parse HEAD)
merge docs "docs: tell the step" docs/guide.md
expect push "$before" HEAD "code=true" "a docs-only merge after a feat merge that has no release"

setup
move "fix: move a file" packages/flow/src/index.ts docs/index.md
before=$(git rev-parse HEAD)
change README.md
expect push "$before" HEAD "code=true" "a docs-only push after a fix commit that moves a source file"

setup
commit "refactor!: remove a step" packages/flow/src/index.ts
before=$(git rev-parse HEAD)
change README.md
expect push "$before" HEAD "code=true" "a docs-only push after a breaking change with !"

setup
commit "refactor: remove a step\n\nBREAKING CHANGE: the step is gone." packages/flow/src/index.ts
before=$(git rev-parse HEAD)
change README.md
expect push "$before" HEAD "code=true" "a docs-only push after a breaking change with a footer"

# A commit of type ci, test or chore makes no release. Its pull request ran all
# the jobs.
setup
commit "ci: pin an action" .github/workflows/ci.yml
before=$(git rev-parse HEAD)
change README.md
expect push "$before" HEAD "code=false" "a docs-only push after a ci commit that has no release"

# If next-release.ts gives an error, the safe result is "code=true".
broken=$root/next-release.ts
echo "process.exit(1);" >"$broken"
export NEXT_RELEASE="$broken"
expect push "$before" HEAD "code=true" "a docs-only push when next-release.ts gives an error"
unset NEXT_RELEASE

# The type of a commit gives the release, not the files of the commit.
setup
git switch -q -c feature
commit "feat: tell the option" docs/guide.md
commit "refactor: add the option" packages/flow/src/index.ts
git switch -q main
git merge -q --no-ff -m "Merge feature" feature
before=$(git rev-parse HEAD)
change README.md
expect push "$before" HEAD "code=true" "a docs-only push after a feat commit with only docs and a refactor commit with code"

setup
commit "fix: correct a link" README.md
before=$(git rev-parse HEAD)
change docs/guide.md
expect push "$before" HEAD "code=true" "a docs-only push after a fix commit with only docs"

setup
commit "feat: add a step" packages/flow/src/index.ts
before=$(git rev-parse HEAD)
release v0.2.0
expect push "$before" HEAD "code=false" "the changelog commit of a release"
before=$(git rev-parse HEAD)
change docs/guide.md README.md
expect push "$before" HEAD "code=false" "a docs-only push with only docs since the last release tag"

setup
git tag -d v0.1.0 >/dev/null
git tag -a docs-1 -m "not a release tag"
change packages/flow/src/index.ts
before=$(git rev-parse HEAD)
change README.md
expect push "$before" HEAD "code=true" "a docs-only push with no release tag"

setup
commit "feat: add a step" packages/flow/src/index.ts
main=$(git rev-parse HEAD)
git switch -q -c feature
change docs/guide.md
expect pull_request "$main" HEAD "code=false" "a docs-only pull request after a feat commit of main that has no release"

if [ "$failures" -gt 0 ]; then
  echo "$failures of $cases cases failed."
  exit 1
fi
echo "All $cases cases passed."
