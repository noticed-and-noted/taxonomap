#!/bin/bash
# Bakes the world's dots on your own machine, into .cache/dots/site. Never run it in CI.
# Needs Python 3.13, about 45 GB of downloads and 30 GB of disk. Run it again to pick up a count that stopped.
# Usage: bash scripts/dots/bake.sh [python3.13]
set -euo pipefail
scripts=$(cd "$(dirname "$0")" && pwd)
python=${1:-python3}
mkdir -p "$scripts/../../.cache/dots"
cd "$scripts/../../.cache/dots"

[ -d venv ] || "$python" -m venv venv
venv/bin/pip install --quiet --requirement "$scripts/requirements.txt"
version=$(cat "$scripts"/*.{py,txt} | shasum -a 256 | cut -c1-6)

# A count is kept until places.py changes.
places=places-$(shasum -a 256 "$scripts/places.py" | cut -c1-6)
[ -f "$places.done" ] || { venv/bin/python -B "$scripts/places.py" "$places" > "$places.part" && mv "$places.part" "$places.done"; }
snapshot=$(cat "$places.done")
venv/bin/python -B "$scripts/poles.py" poles.json "$snapshot"
venv/bin/python -B "$scripts/bake.py" "$places" tiles
rm -rf site
mkdir site
venv/bin/python -B "$scripts/pack.py" tiles site "$snapshot" "$snapshot-$version" poles.json
echo "Baked $snapshot-$version: $(find site -type f | wc -l) files, $(du -sh site | cut -f1)"
