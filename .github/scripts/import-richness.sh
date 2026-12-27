#!/usr/bin/env bash
# Fetches richness maps baked on someone's own machine, from the draft release named after the scripts that made them,
# and prints "snapshot=DATE" for $GITHUB_OUTPUT. Prints nothing when there is no such release.
# "Richness maps" in docs/architecture.md says how to upload them.
#
# Usage: SCRIPTS=hash GH_REPO=owner/name GH_TOKEN=token import-richness.sh SITE_FOLDER
# The token needs write access to contents: GitHub shows drafts to nobody else.
set -euo pipefail

site=$1
asset_name=richness.tar

asset=$(
  gh api "repos/$GH_REPO/releases?per_page=100" |
    jq --raw-output --arg tag "richness-$SCRIPTS" --arg name "$asset_name" \
      'first(.[] | select(.draft and .tag_name == $tag) | .assets[] | select(.name == $name and .state == "uploaded") | .id) // empty'
)
if [ -z "$asset" ]; then
  echo "No maps uploaded for scripts $SCRIPTS" >&2
  exit 0
fi

mkdir -p "$site"
gh api --header 'Accept: application/octet-stream' "repos/$GH_REPO/releases/assets/$asset" | tar -x -C "$site"

# The page finds its files through the version, so maps from other scripts, or a wrongly packed folder, stop here.
snapshot=$(jq --raw-output '.snapshot' "$site/index.json")
version=$(jq --raw-output '.version' "$site/index.json")
if [ "$version" != "$snapshot-$SCRIPTS" ] || [ ! -f "$site/$version/groups.json" ]; then
  echo "The uploaded maps are version $version, not $snapshot-$SCRIPTS, or lack their files" >&2
  exit 1
fi
echo "Took the uploaded maps, version $version" >&2
echo "snapshot=$snapshot"
