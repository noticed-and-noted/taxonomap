#!/bin/bash
# Uploads the dots bake.sh made to their Cloudflare R2 bucket, public at once at https://dots.taxonomap.com.
# Every page reads the new dots from its next load. Earlier bakes stay in folders of their own until deleted by hand.
# Needs Node and a Cloudflare sign-in (`npx wrangler login`).
# Usage: bash scripts/dots/upload.sh
set -euo pipefail
cd "$(dirname "$0")/../../.cache/dots"
bucket=taxonomap-dots-eu
wrangler() { npx --yes wrangler@4 "$@"; }

# Each bake has a folder of its own, so its files never change; the index says which folder is current, so it goes last.
version=$(node --print 'JSON.parse(fs.readFileSync("site/index.json")).version')
node --eval '
  const files = fs.readdirSync("site", { recursive: true }).filter((name) => name.endsWith(".bin"));
  fs.writeFileSync("upload.json", JSON.stringify(files.map((name) => ({ key: name, file: `site/${name}` }))));
  console.log(`${files.length} files`);
'
wrangler r2 bulk put "$bucket" --remote --filename upload.json --content-type application/octet-stream \
  --cache-control 'public, max-age=31536000, immutable'
wrangler r2 object put "$bucket/index.json" --remote --file site/index.json --content-type application/json \
  --cache-control no-cache
echo "Uploaded $version"
