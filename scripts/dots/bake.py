"""Bakes a country's places into map tiles, one dot per place.

Usage: python bake.py PLACES_FILE OUTPUT_DIR SNAPSHOT VERSION

PLACES_FILE is places.py's output, and VERSION names the folder in OUTPUT_DIR, so it must change whenever the tiles do.
A tile is a gzipped Mapbox vector tile, whose features are multi-points, one per number of records (`total`), the
busiest last so that they draw on top. Each also has its tile's `zoom`, which sets how large its dots are drawn. Tiles past zoom BUNDLED share a file with the others under the same zoom
BUNDLED tile, as Cloudflare Pages allows 20,000 files a site. A file, VERSION/zoom/x-y.bin, is the length of each of its
tiles (a 32-bit number, 0 for one with no dots), row by row, then the tiles. `src/lib/map/dotTiles.ts` reads them.

On the finest tiles every place is a dot. On coarser ones the places that share a 2 px square are one dot, with their
records added up, so no record is left out of any zoom.
"""

import gzip
import json
import sys
import time
from collections import defaultdict
from pathlib import Path

import duckdb
import numpy as np

from places import PLACE_BITS

FORMAT = 1
FINEST = 12
BUNDLED = 10
LAYER = b'dots'
# MapLibre draws a tile 512 px across, so this is a dot every 2 px.
SQUARES_BITS = 8
FINEST_BITS = PLACE_BITS - FINEST
ROUND_TRIP = 6

# Protocol buffer tags: field number × 8 + wire type.
TILE_LAYER, LAYER_NAME, LAYER_FEATURE, LAYER_KEY, LAYER_VALUE = 0x1A, 0x0A, 0x12, 0x1A, 0x22
LAYER_EXTENT, LAYER_VERSION = 0x28, 0x78
FEATURE_TAGS, FEATURE_TYPE, FEATURE_GEOMETRY = 0x12, 0x18, 0x22
VALUE_UINT = 0x28
POINT = 1
MOVE_TO = 1


def varint(number: int) -> bytes:
    """One number as a protocol buffer varint."""
    encoded = bytearray()
    while number > 0x7F:
        encoded.append(number & 0x7F | 0x80)
        number >>= 7
    encoded.append(number)
    return bytes(encoded)


def varints(numbers: np.ndarray) -> bytes:
    """Many numbers below 2^28, one after another."""
    numbers = numbers.astype(np.uint32)
    groups = np.stack([numbers >> shift & 0x7F for shift in (0, 7, 14, 21)], axis=1).astype(np.uint8)
    lengths = 1 + (numbers > 0x7F).astype(int) + (numbers > 0x3FFF) + (numbers > 0x1FFFFF)
    places = np.arange(4)
    groups[places < lengths[:, None] - 1] |= 0x80
    return groups[places < lengths[:, None]].tobytes()


def field(tag: int, content: bytes) -> bytes:
    """A length-prefixed field."""
    return bytes([tag]) + varint(len(content)) + content


def multi_point(across: np.ndarray, down: np.ndarray) -> bytes:
    """A geometry: one move to every point, each a step from the last."""
    steps = np.stack([np.diff(across, prepend=0), np.diff(down, prepend=0)], axis=1).ravel()
    return varint(len(across) << 3 | MOVE_TO) + varints(steps << 1 ^ steps >> 63)


def encode_tile(across: np.ndarray, down: np.ndarray, totals: np.ndarray, extent: int, zoom: int) -> bytes:
    """A tile from its dots, sorted by total and then place."""
    values, firsts = np.unique(totals, return_index=True)
    edges = [*firsts, len(totals)]
    features, table = bytearray(), bytearray()
    for index, value in enumerate(values):
        start, stop = edges[index], edges[index + 1]
        geometry = multi_point(across[start:stop], down[start:stop])
        # The first key's own value, then the second's, which every feature shares.
        tags = field(FEATURE_TAGS, varint(0) + varint(index) + varint(1) + varint(len(values)))
        features += field(LAYER_FEATURE, tags + bytes([FEATURE_TYPE, POINT]) + field(FEATURE_GEOMETRY, geometry))
        table += field(LAYER_VALUE, bytes([VALUE_UINT]) + varint(int(value)))
    keys = field(LAYER_KEY, b'total') + field(LAYER_KEY, b'zoom')
    table += field(LAYER_VALUE, bytes([VALUE_UINT]) + varint(zoom))
    header = field(LAYER_NAME, LAYER)
    footer = bytes([LAYER_EXTENT]) + varint(extent) + bytes([LAYER_VERSION]) + varint(2)
    return field(TILE_LAYER, header + features + keys + table + footer)


def tile_dots(connection: duckdb.DuckDBPyConnection, zoom: int) -> dict[str, np.ndarray]:
    """A zoom's dots: each one's tile and its place in the tile, sorted by tile, total and place."""
    bits = FINEST_BITS if zoom == FINEST else SQUARES_BITS
    shift = PLACE_BITS - zoom - bits
    mask = (1 << bits) - 1
    return connection.execute(
        f"""with dots as (select x >> {shift} as x, y >> {shift} as y, sum(total)::ubigint as total
                from places group by all)
            select (x >> {bits})::bigint as tile_x, (y >> {bits})::bigint as tile_y,
                (x & {mask})::bigint as across, (y & {mask})::bigint as down, total
            from dots order by tile_x, tile_y, total, across >> {ROUND_TRIP}, down, across"""
    ).fetchnumpy()


def bundle(tiles: dict[int, bytes], depth: int) -> bytes:
    """A file: how long each of its tiles is, then the tiles."""
    held = [tiles.get(place, b'') for place in range(1 << 2 * depth)]
    return np.array([len(tile) for tile in held], '<u4').tobytes() + b''.join(held)


def bake_zoom(connection: duckdb.DuckDBPyConnection, zoom: int, folder: Path) -> list[str]:
    """Writes a zoom's files. Returns their names."""
    dots = tile_dots(connection, zoom)
    folder.mkdir(parents=True)
    depth = max(0, zoom - BUNDLED)
    extent = 1 << (FINEST_BITS if zoom == FINEST else SQUARES_BITS)
    keys, firsts = np.unique(dots['tile_x'] << FINEST | dots['tile_y'], return_index=True)
    edges = [*firsts, len(dots['total'])]
    files: dict[str, dict[int, bytes]] = defaultdict(dict)
    for key, start, stop in zip(keys.tolist(), edges, edges[1:]):
        across, down = key >> FINEST, key & (1 << FINEST) - 1
        content = encode_tile(*(dots[name][start:stop] for name in ('across', 'down', 'total')), extent, zoom)
        place = (down & (1 << depth) - 1) << depth | across & (1 << depth) - 1
        files[f'{across >> depth}-{down >> depth}'][place] = gzip.compress(content, 9, mtime=0)
    sizes = [(folder / f'{name}.bin').write_bytes(bundle(tiles, depth)) for name, tiles in files.items()]
    print(
        f'zoom {zoom}: {len(dots["total"]):,} dots, {len(keys):,} tiles, {len(sizes):,} files,',
        f'{sum(sizes) / 1e6:.1f} MB, largest {max(sizes) / 1e3:.0f} kB',
        flush=True,
    )
    return list(files)


def bake(places: str, output: Path, snapshot: str, version: str) -> None:
    """Writes every zoom's tiles, then the index that names them."""
    started = time.time()
    connection = duckdb.connect()
    connection.execute('set enable_progress_bar=false')
    connection.execute(f"create table places as from read_parquet('{places}')")
    names = [bake_zoom(connection, zoom, output / version / str(zoom)) for zoom in range(FINEST + 1)]
    count, records = connection.execute('select count(*), sum(total)::bigint from places').fetchone()
    # Every other zoom's files follow from this one's: the tiles over them, and bundles by the same names.
    index = dict(format=FORMAT, version=version, snapshot=snapshot, places=count, records=records, tiles=names[BUNDLED])
    (output / 'index.json').write_text(json.dumps(index, separators=(',', ':')))
    print(f'{count:,} places, {records:,} records, {time.time() - started:.0f} s')


if __name__ == '__main__':
    places_file, output_dir, snapshot_date, version_name = sys.argv[1:]
    bake(places_file, Path(output_dir), snapshot_date, version_name)
