#!/bin/bash
# Uploads the dots bake.sh made to their Cloudflare R2 bucket, public at once at https://dots.taxonomap.com.
# Every page reads the new dots from its next load. Earlier bakes stay in folders of their own until deleted by hand.
# Cloudflare takes about 1,200 requests every 5 minutes, and each file is one, so the world takes an hour and a half. A
# run that stops picks up at the batch it had reached. Needs Node and a Cloudflare sign-in (`npx wrangler login`).
# Usage: bash scripts/dots/upload.sh
set -euo pipefail
cd "$(dirname "$0")/../../.cache/dots"
bucket=taxonomap-dots-eu
wrangler() { npx --yes wrangler@4 "$@"; }

# Tries a command until it works, waiting longer each time.
persist() {
  for attempt in $(seq "$attempts"); do
    if "$@"; then return; fi
    sleep $((attempt * batch_seconds))
  done
  return 1
}

# Larger batches fail more often, and each failure sends its whole batch again.
batch_files=100
batch_seconds=30
attempts=5

# Each bake has a folder of its own, so its files never change; the index says which folder is current, so it goes last.
version=$(node --print 'JSON.parse(fs.readFileSync("site/index.json")).version')
batches=upload-$version
if [ ! -d "$batches" ]; then
  mkdir "$batches.part"
  node --eval '
    const [folder, size] = [process.argv[1], Number(process.argv[2])];
    const names = fs.readdirSync("site", { recursive: true }).filter((name) => name.endsWith(".bin"));
    const files = names.map((name) => ({ key: name, file: `site/${name}` }));
    for (let first = 0; first < files.length; first += size) {
      const batch = JSON.stringify(files.slice(first, first + size));
      fs.writeFileSync(`${folder}/${String(first / size).padStart(4, "0")}.json`, batch);
    }
  ' "$batches.part" "$batch_files"
  mv "$batches.part" "$batches"
fi

for batch in "$batches"/*.json; do
  [ -e "$batch" ] || break
  started=$SECONDS
  persist wrangler r2 bulk put "$bucket" --remote --filename "$batch" --content-type application/octet-stream \
    --cache-control 'public, max-age=31536000, immutable'
  mv "$batch" "$batch.done"
  left=$((batch_seconds - SECONDS + started))
  if [ "$left" -gt 0 ]; then sleep "$left"; fi
done
for index in site/"$version"/*/index.json site/"$version"/poles.json; do
  persist wrangler r2 object put "$bucket/${index#site/}" --remote --file "$index" --content-type application/json \
    --cache-control 'public, max-age=31536000, immutable'
done
persist wrangler r2 object put "$bucket/index.json" --remote --file site/index.json --content-type application/json \
  --cache-control no-cache
echo "Uploaded $version"
