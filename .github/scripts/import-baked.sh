#!/usr/bin/env bash
# Fetches maps baked on someone's own machine, from the draft release named after them and the scripts that made them,
# and prints "snapshot=DATE" for $GITHUB_OUTPUT. Prints nothing when there is no such release.
# "Richness maps" and "The dots trial" in docs/architecture.md say how to upload them.
#
# Usage: SCRIPTS=hash GH_REPO=owner/name GH_TOKEN=token import-baked.sh NAME SITE_FOLDER EXPECTED_FILE
# NAME is richness or dots. EXPECTED_FILE is one the maps must hold, in their version's folder.
# The token needs write access to contents: GitHub shows drafts to nobody else.
set -euo pipefail

name=$1
site=$2
expected_file=$3
asset_name=$name.tar

asset=$(
  gh api "repos/$GH_REPO/releases?per_page=100" |
    jq --raw-output --arg tag "$name-$SCRIPTS" --arg name "$asset_name" \
      'first(.[] | select(.draft and .tag_name == $tag) | .assets[] | select(.name == $name and .state == "uploaded") | .id) // empty'
)
if [ -z "$asset" ]; then
  echo "No $name maps uploaded for scripts $SCRIPTS" >&2
  exit 0
fi

mkdir -p "$site"
gh api --header 'Accept: application/octet-stream' "repos/$GH_REPO/releases/assets/$asset" | tar -x -C "$site"

# The page finds its files through the version, so maps from other scripts, or a wrongly packed folder, stop here.
snapshot=$(jq --raw-output '.snapshot' "$site/index.json")
version=$(jq --raw-output '.version' "$site/index.json")
if [ "$version" != "$snapshot-$SCRIPTS" ] || [ ! -f "$site/$version/$expected_file" ]; then
  echo "The uploaded maps are version $version, not $snapshot-$SCRIPTS, or lack their files" >&2
  exit 1
fi
echo "Took the uploaded $name maps, version $version" >&2
echo "snapshot=$snapshot"
