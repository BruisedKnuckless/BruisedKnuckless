#!/bin/bash
# Downloads the public GitHub data the Minecraft panels are drawn from, into data/.
# Also fetches the Devicon logo of any top-5 language that tools/logos doesn't have yet.
# Usage: tools/fetch-data.sh [github-username]     (GITHUB_TOKEN is used when set)
set -euo pipefail
USER_NAME="${1:-BruisedKnuckless}"
cd "$(dirname "$0")/.."
mkdir -p data tools/logos

AUTH=()
if [ -n "${GITHUB_TOKEN:-}" ]; then AUTH=(-H "Authorization: Bearer $GITHUB_TOKEN"); fi
api() { curl -sfL --retry 3 ${AUTH[@]+"${AUTH[@]}"} -H "Accept: application/vnd.github+json" "https://api.github.com/$1"; }

curl -sfL --retry 3 "https://github.com/users/$USER_NAME/contributions" -o data/contributions.html
api "users/$USER_NAME" > data/user.json
api "users/$USER_NAME/repos?per_page=100&type=owner" > data/repos.json

echo '{}' > data/languages.json
for repo in $(jq -r '.[] | select(.fork | not) | .name' data/repos.json); do
  api "repos/$USER_NAME/$repo/languages" > data/one-repo.json
  jq -s '.[1] as $r | .[0] | reduce ($r | to_entries[]) as $e (.; .[$e.key] += $e.value)' \
    data/languages.json data/one-repo.json > data/sum.json
  mv data/sum.json data/languages.json
done
rm -f data/one-repo.json

jq -r --slurpfile names tools/logo-names.json \
  'to_entries | sort_by(-.value) | .[:5][] | ($names[0][.key] // (.key | ascii_downcase | gsub("[^a-z0-9]"; "")))' \
  data/languages.json | while read -r slug; do
  [ -f "tools/logos/$slug-original.svg" ] && continue
  for style in original plain; do
    if curl -sfL "https://raw.githubusercontent.com/devicons/devicon/master/icons/$slug/$slug-$style.svg" -o "data/logo.svg" \
       && grep -q '<svg' data/logo.svg && ! grep -qiE '<script|on[a-z]+=|href="http' data/logo.svg; then
      mv data/logo.svg "tools/logos/$slug-original.svg"; break
    fi
  done
  rm -f data/logo.svg
done
echo "data/ updated for $USER_NAME"
