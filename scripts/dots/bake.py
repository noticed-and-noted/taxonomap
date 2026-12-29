"""Bakes the world's places into map tiles, one dot per place.

Usage: python bake.py PLACES_DIR TILES_DIR

TILES_DIR gets a folder for each set of dots: `all`, and one for each group of life, which count only its records.

PLACES_DIR is places.py's output. pack.py then packs TILES_DIR into the files the site serves. A tile is a gzipped
Mapbox vector tile, whose features are multi-points, one per number of records (`total`), the busiest last so that they
draw on top. Each also has its tile's `zoom`, which sets how large its dots are drawn.

On the finest tiles every place is a dot. On coarser ones the places that share a small square are one dot, with their
records added up. The dot sits on the busiest of them, not in the middle of the square, as dots in rows would show as a
grid. So would records rounded to the middle of a 1 km square or larger, so coarser tiles count only `exact` ones.

The world is baked a piece at a time, several at once, down to PIECE_ZOOM. The squares of that zoom, a small part of all
the places, are kept to bake the coarser zooms from.
"""

import gzip
import json
import os
import shutil
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import duckdb
import numpy as np

from places import KIND_NUMBERS, PIECE_ZOOM, PLACE_BITS

FINEST = 12
EVERYTHING = 'all'
# The kinds of life in each set but the first.
GROUPS = {name: (number,) for name, number in KIND_NUMBERS.items()}
GROUPS['plants'] += (KIND_NUMBERS['mosses'],)
SETS = (EVERYTHING, *GROUPS)
LAYER = b'dots'
# The page draws a tile 256 to 512 px across, so this is a dot every 1 to 2 px, placed to a quarter of that.
SQUARES_BITS = 8
SHARED_BITS = 10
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


def open_piece(folder: Path) -> duckdb.DuckDBPyConnection:
    """A database of one piece's places, each once for each kind of life there."""
    connection = duckdb.connect()
    connection.execute('set enable_progress_bar=false; set threads=1')
    connection.execute(
        f"""create table kinds as select x, y, kind, sum(total)::ubigint as total, sum(exact)::ubigint as exact
        from read_parquet('{folder}/*.parquet', hive_partitioning=false) group by all"""
    )
    return connection


def choose_places(connection: duckdb.DuckDBPyConnection, name: str) -> None:
    """Makes the table `places`: those with a record in a set, each once."""
    kinds = '' if name == EVERYTHING else f'where kind in ({", ".join(map(str, GROUPS[name]))})'
    connection.execute(
        f"""create or replace table places as
        select x, y, sum(total)::ubigint as total, sum(exact)::ubigint as exact from kinds {kinds} group by x, y"""
    )


def join_squares(connection: duckdb.DuckDBPyConnection, zoom: int, source: str) -> None:
    """Makes the table `squares`: a zoom's, each with its records and its busiest place, from places or finer squares."""
    square = PLACE_BITS - zoom - SQUARES_BITS
    # Most places tie on one record, so a hash picks among them: the first would always be at one side of its square.
    busiest = "arg_max(best, {'records': best.records, 'pick': hash(best.x, best.y)})"
    connection.execute(
        f"""create or replace table squares as
        select sum(total)::ubigint as total, {busiest} as best
        from ({source}) group by best.x >> {square}, best.y >> {square}"""
    )


PLACES_AS_SQUARES = "select exact as total, {'x': x, 'y': y, 'records': exact} as best from places where exact > 0"
PLACES_AS_DOTS = 'select x, y, total from places'
SQUARES_AS_DOTS = 'select best.x as x, best.y as y, total from squares'


def tile_dots(connection: duckdb.DuckDBPyConnection, zoom: int, source: str) -> dict[str, np.ndarray]:
    """A zoom's dots: each one's tile and its place in the tile, sorted by tile, total and place."""
    bits = FINEST_BITS if zoom == FINEST else SHARED_BITS
    shift = PLACE_BITS - zoom - bits
    mask = (1 << bits) - 1
    return connection.execute(
        f"""with dots as (select x >> {shift} as x, y >> {shift} as y, total from ({source}))
            select (x >> {bits})::bigint as tile_x, (y >> {bits})::bigint as tile_y,
                (x & {mask})::bigint as across, (y & {mask})::bigint as down, total
            from dots order by tile_x, tile_y, total, across >> {ROUND_TRIP}, down, across"""
    ).fetchnumpy()


def write_tiles(dots: dict[str, np.ndarray], zoom: int, target: Path) -> None:
    """Writes tiles end to end in TARGET.tiles, and each one's column, row and length in TARGET.npy; none for no dots."""
    if not len(dots['total']):
        return
    extent = 1 << (FINEST_BITS if zoom == FINEST else SHARED_BITS)
    keys, firsts = np.unique(dots['tile_x'] << FINEST | dots['tile_y'], return_index=True)
    edges = [*firsts, len(dots['total'])]
    entries = np.zeros((len(keys), 3), np.uint32)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.with_suffix('.tiles').open('wb') as file:
        for index, (key, start, stop) in enumerate(zip(keys.tolist(), edges, edges[1:])):
            content = encode_tile(*(dots[name][start:stop] for name in ('across', 'down', 'total')), extent, zoom)
            length = file.write(gzip.compress(content, 9, mtime=0))
            entries[index] = key >> FINEST, key & (1 << FINEST) - 1, length
    np.save(target.with_suffix('.npy'), entries)


def bake_set(connection: duckdb.DuckDBPyConnection, piece: str, output: Path) -> tuple[int, int]:
    """Bakes a piece's tiles of the places chosen, from PIECE_ZOOM up, keeps its squares, and counts what it holds."""
    write_tiles(tile_dots(connection, FINEST, PLACES_AS_DOTS), FINEST, output / str(FINEST) / piece)
    source = PLACES_AS_SQUARES
    for zoom in range(FINEST - 1, PIECE_ZOOM - 1, -1):
        join_squares(connection, zoom, source)
        write_tiles(tile_dots(connection, zoom, SQUARES_AS_DOTS), zoom, output / str(zoom) / piece)
        source = 'select * from squares'
    connection.execute(f"copy squares to '{output}/squares/{piece}.parquet' (format parquet)")
    return connection.execute('select count(*), coalesce(sum(total), 0)::bigint from places').fetchone()


def bake_piece(folder: Path, output: Path) -> dict[str, tuple[int, int]]:
    """Bakes a piece's tiles of every set, and counts each one's places and records."""
    connection = open_piece(folder)
    counts = {}
    for name in SETS:
        choose_places(connection, name)
        counts[name] = bake_set(connection, folder.name, output / name)
    return counts


def bake_coarse(output: Path) -> None:
    """Bakes the zooms below PIECE_ZOOM, whole."""
    connection = duckdb.connect()
    connection.execute('set enable_progress_bar=false')
    source = f"select * from read_parquet('{output}/squares/*.parquet')"
    for zoom in range(PIECE_ZOOM - 1, -1, -1):
        join_squares(connection, zoom, source)
        write_tiles(tile_dots(connection, zoom, SQUARES_AS_DOTS), zoom, output / str(zoom) / 'whole')
        source = 'select * from squares'
    print(f'zooms below {PIECE_ZOOM} of {output.name}', flush=True)


def bake(places: Path, output: Path, workers: int) -> None:
    """Bakes every piece, then the coarser zooms, and notes what they hold."""
    started = time.time()
    shutil.rmtree(output, ignore_errors=True)
    for name in SETS:
        (output / name / 'squares').mkdir(parents=True)
    # The largest first, so that none is left running alone at the end.
    folders = sorted(places.glob('piece=*'), key=lambda folder: -sum(file.stat().st_size for file in folder.iterdir()))
    counts = []
    with ProcessPoolExecutor(workers) as pool:
        for count in pool.map(bake_piece, folders, [output] * len(folders)):
            counts.append(count)
            print(f'{time.time() - started:.0f}s piece {len(counts)} of {len(folders)}', flush=True)
    for name in SETS:
        bake_coarse(output / name)
        places_held, records = map(sum, zip(*(count[name] for count in counts)))
        (output / name / 'totals.json').write_text(json.dumps(dict(places=places_held, records=records)))
        print(f'{name}: {places_held:,} places, {records:,} records, {time.time() - started:.0f} s', flush=True)


if __name__ == '__main__':
    places_dir, tiles_dir = sys.argv[1:]
    bake(Path(places_dir), Path(tiles_dir), max(1, min(8, os.cpu_count() or 1)))
