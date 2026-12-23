"""Bakes richness and coverage maps of every species group at every hex size, as small files the site can serve.

Usage: python bake.py COUNTS_DIR OUTPUT_DIR SNAPSHOT VERSION

COUNTS_DIR is count.py's output, and VERSION names the folder in OUTPUT_DIR, so it must change whenever the maps do.
`src/lib/richness/groupMaps.ts` reads the files; the two describe one format.
"""

import ctypes
import json
import multiprocessing
import subprocess
import sys
import time
import zlib
from collections import defaultdict
from pathlib import Path

import duckdb
import numpy as np

from groups import RANKS, Group, all_groups, number_species, parents_of, row_ranges
from hexes import CHILDREN, hexes_at, neighbours, place_sql

HERE = Path(__file__).resolve().parent
FORMAT = 2
COARSEST, REFERENCE, FINEST = 2, 3, 5
# From this resolution up, files hold one of the globe's 122 base cells, so a zoomed-in map loads only its surroundings.
FIRST_TILED = 4
FILE_BYTES = 200_000
# NEST needs this many species in a hex, so a group that never has them has no richness map.
LEAST_SPECIES = 6
WORKERS = 4
ROWS_PER_TASK = 2_000_000
# Records per species around a hex: below the first an estimate is thin, from the second it is firm.
THIN_DEPTH, FIRM_DEPTH = 30, 300
# The groups a hexagon's rating lists, kept together so that one small file answers for all of them. Some of these names
# are also a genus's, so only ranks from class up count.
MAIN_GROUPS = (
    'Life', 'Plantae', 'Fungi', 'Mollusca', 'Insecta', 'Arachnida',
    'Aves', 'Mammalia', 'Reptilia', 'Amphibia', 'Teleostei',
)  # fmt: skip
SMALLEST_MAIN_RANK = 'class'
RECORD_STEPS = 13
COVERAGE_STEPS = 200
LARGEST_COUNT = 65_535
PEAK_PERCENTILE = 97

started = time.time()


def say(*words: object) -> None:
    """Prints progress with the seconds so far."""
    print(f'{time.time() - started:.0f}s', *words, flush=True)


class GroupMap(ctypes.Structure):
    """The C code's output: one row per hex that holds the group."""

    _fields_ = [(name, ctypes.c_void_p) for name in ('cells', 'found', 'records', 'coverage', 'depths', 'richness')]


def compile_library(folder: Path) -> ctypes.CDLL:
    """Builds group_map.c for this machine."""
    library = folder / 'group_map.so'
    source = str(HERE / 'group_map.c')
    subprocess.run(['cc', '-O3', '-march=native', '-shared', '-fPIC', '-o', str(library), source], check=True)
    return ctypes.CDLL(str(library))


def pointer(values: np.ndarray) -> ctypes.c_void_p:
    """An array's address, for C."""
    return ctypes.c_void_p(values.ctypes.data)


class Level:
    """One hex size's rows, sorted by species, and what its workers share."""

    def __init__(self, connection: duckdb.DuckDBPyConnection, resolution: int, library: ctypes.CDLL):
        rows = connection.execute(
            f'select place, number, records from rows{resolution} order by number, place'
        ).fetchnumpy()
        self.resolution = resolution
        self.places, self.species, self.records = (
            np.ascontiguousarray(rows[name], np.uint32) for name in ('place', 'number', 'records')
        )
        self.near = neighbours(connection, np.unique(self.places), resolution)
        self.slots = np.zeros(hexes_at(resolution), np.int32)
        self.library = library

    def map_group(self, group: Group, start: int, stop: int) -> dict[str, np.ndarray]:
        """The group's map, by hex."""
        most = min(stop - start, len(self.slots))
        kinds = dict(cells='u4', found='u4', records='f8', coverage='f4', depths='f4', richness='f4')
        columns = {name: np.empty(most, kind) for name, kind in kinds.items()}
        held = self.library.group_map(
            *(pointer(rows[start:stop]) for rows in (self.places, self.species, self.records)),
            ctypes.c_uint(stop - start), ctypes.c_uint(group.first), ctypes.c_uint(group.last - group.first + 1),
            pointer(self.near), ctypes.c_uint(len(self.slots)), pointer(self.slots),
            ctypes.byref(GroupMap(*(pointer(column) for column in columns.values()))),
        )  # fmt: skip
        return {name: column[:held] for name, column in columns.items()}


def encode(columns: dict[str, np.ndarray], tile_size: int) -> bytes:
    """Packs one tile's hexes: the count, then each column in turn, compressed."""
    has_richness = columns['richness'] >= 0
    firmness = 1 + (columns['depths'] >= THIN_DEPTH) + (columns['depths'] >= FIRM_DEPTH)
    streams = [
        np.diff(columns['cells'] % tile_size, prepend=0).astype('<u2'),
        np.where(has_richness, np.minimum(np.rint(columns['richness']), LARGEST_COUNT), 0).astype('<u2'),
        np.minimum(columns['found'], LARGEST_COUNT).astype('<u2'),
        np.rint(np.log(columns['records']) * RECORD_STEPS).astype('u1'),
        np.where(columns['coverage'] < 0, 0, 1 + np.rint(columns['coverage'] * COVERAGE_STEPS)).astype('u1'),
        np.where(has_richness, firmness, 0).astype('u1'),
    ]
    return zlib.compress(b''.join([np.uint32(len(has_richness)).tobytes(), *(s.tobytes() for s in streams)]), 9)


def tile_size_at(resolution: int) -> int:
    """How many hexes one tile spans."""
    return CHILDREN**resolution if resolution >= FIRST_TILED else hexes_at(resolution)


def peak_of(columns: dict[str, np.ndarray]) -> int:
    """The richness its colours are fitted to: all but the richest few firm hexes, or the richest where none is firm."""
    firm = columns['richness'][columns['depths'] >= FIRM_DEPTH]
    if len(firm):
        return round(float(np.percentile(firm, PEAK_PERCENTILE)))
    return round(float(max(columns['richness'].max(), 0)))


level: Level  # The hex size being baked. Workers are forked, so they share it without copying.


def bake_groups(task: list[tuple[int, Group, int, int]]) -> list[tuple[int, int, int, dict[int, bytes]]]:
    """Maps some groups: each one's place in the list, most species in a hex, peak and packed tiles."""
    size = tile_size_at(level.resolution)
    results = []
    for place, group, start, stop in task:
        columns = level.map_group(group, start, stop)
        tiles, firsts = np.unique(columns['cells'] // size, return_index=True)
        edges = [*firsts, len(columns['cells'])]
        packed = {
            int(tile): encode({name: column[a:b] for name, column in columns.items()}, size)
            for tile, a, b in zip(tiles, edges, edges[1:])
        }
        results.append((place, int(columns['found'].max()), peak_of(columns), packed))
    return results


def split_tasks(groups: list[Group], ranges: np.ndarray) -> list[list[tuple[int, Group, int, int]]]:
    """Shares the groups out in similar amounts of work, the largest first."""
    sizes = ranges[:, 1] - ranges[:, 0]
    tasks, waiting, rows = [], [], 0
    for place in np.argsort(-sizes):
        if not sizes[place]:
            continue
        waiting.append((int(place), groups[place], int(ranges[place, 0]), int(ranges[place, 1])))
        rows += sizes[place]
        if rows >= ROWS_PER_TASK:
            tasks.append(waiting)
            waiting, rows = [], 0
    return [*tasks, waiting] if waiting else tasks


def bake_level(connection: duckdb.DuckDBPyConnection, resolution: int, groups: list[Group], library: ctypes.CDLL):
    """Every group's map at one hex size, in the groups' order."""
    global level
    level = Level(connection, resolution, library)
    say('resolution', resolution, 'rows', len(level.places))
    tasks = split_tasks(groups, row_ranges(groups, level.species))
    with multiprocessing.get_context('fork').Pool(WORKERS) as pool:
        results = [result for batch in pool.imap_unordered(bake_groups, tasks) for result in batch]
    say('mapped', len(results), 'groups')
    return sorted(results, key=lambda result: result[0])


def pack_file(held: list[tuple[int, bytes]]) -> bytes:
    """One file of groups: how many, each one's place in the list and length, then their hexes."""
    contents = np.array([len(held), *(number for place, block in held for number in (place, len(block)))], '<u4')
    return contents.tobytes() + b''.join(block for _, block in held)


def main_groups(groups: list[Group]) -> dict[str, int]:
    """Each main group's place in the list, taking the one with the most species where some share a name."""
    places = {}
    for place, group in enumerate(groups):
        if group.name not in MAIN_GROUPS or group.rank > RANKS.index(SMALLEST_MAIN_RANK):
            continue
        held = places.get(group.name)
        if held is None or group.last - group.first > groups[held].last - groups[held].first:
            places[group.name] = place
    return places


def write_level(results: list, main: set[int], folder: Path) -> dict[str, list[int]]:
    """Writes a hex size's files: runs of groups, and the main groups together. Returns each run's first group, by tile."""
    folder.mkdir(parents=True)
    by_tile = defaultdict(list)
    for place, _, _, packed in results:
        for tile, block in packed.items():
            by_tile[tile].append((place, block))
    firsts = {}
    for tile, blocks in sorted(by_tile.items()):
        files, size = [[]], 0
        for place, block in blocks:
            if files[-1] and size + len(block) > FILE_BYTES:
                files.append([])
                size = 0
            files[-1].append((place, block))
            size += len(block)
        for number, held in enumerate(files):
            (folder / f'{tile}-{number}.bin').write_bytes(pack_file(held))
        (folder / f'{tile}-main.bin').write_bytes(pack_file([held for held in blocks if held[0] in main]))
        firsts[str(tile)] = [held[0][0] for held in files]
    return firsts


def load_rows(counts: Path, spill: Path) -> duckdb.DuckDBPyConnection:
    """Adds up the batches, and builds each hex size's rows from the one below it."""
    connection = duckdb.connect()
    connection.execute('install h3 from community; load h3')
    connection.execute(f"set memory_limit='9GB'; set temp_directory='{spill}'; set preserve_insertion_order=false")
    connection.execute('set enable_progress_bar=false')
    connection.execute(f"create view counts as select * from '{counts}/*.parquet'")
    say('species', number_species(connection))
    # Records at 0°, 0° have lost their real place.
    connection.execute(f"""create table rows{FINEST} as
        select {place_sql('cell', FINEST)} as place, number, sum(records)::uinteger as records
        from counts join species using (species)
        where cell <> h3_latlng_to_cell(0, 0, {FINEST})::ubigint group by all""")
    for resolution in range(FINEST - 1, COARSEST - 1, -1):
        connection.execute(f"""create table rows{resolution} as
            select (place // {CHILDREN})::uinteger as place, number, sum(records)::uinteger as records
            from rows{resolution + 1} group by all""")
    say('rows added up')
    return connection


def write_groups(groups: list[Group], peaks: list[int], folder: Path) -> None:
    """Writes the list of groups the page searches."""
    table = {
        'ranks': RANKS,
        'names': [group.name for group in groups],
        'rankOf': [group.rank for group in groups],
        'parents': parents_of(groups),
        'species': [group.last - group.first + 1 for group in groups],
        'peaks': peaks,
    }
    (folder / 'groups.json').write_text(json.dumps(table, ensure_ascii=False, separators=(',', ':')))


def bake(counts: Path, output: Path, snapshot: str, version: str) -> None:
    """Runs the whole bake."""
    folder = output / version
    folder.mkdir(parents=True)
    connection = load_rows(counts, counts.parent / 'spill')
    library = compile_library(output)
    species_count = connection.execute('select count(*) from species').fetchone()[0]
    candidates = all_groups(connection, species_count)
    coarsest = bake_level(connection, COARSEST, candidates, library)
    groups = [candidates[place] for place, most_found, _, _ in coarsest if most_found >= LEAST_SPECIES]
    say('groups with a map', len(groups), 'of', len(candidates))
    main = main_groups(groups)
    say('main groups', ', '.join(main))
    files = {}
    for resolution in range(COARSEST, FINEST + 1):
        results = bake_level(connection, resolution, groups, library)
        if resolution == REFERENCE:
            write_groups(groups, [peak for _, _, peak, _ in results], folder)
        files[resolution] = write_level(results, set(main.values()), folder / str(resolution))
    index = {'format': FORMAT, 'version': version, 'snapshot': snapshot, 'main': main, 'files': files}
    (output / 'index.json').write_text(json.dumps(index, separators=(',', ':')))
    (output / 'group_map.so').unlink()
    say('done')


if __name__ == '__main__':
    bake(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], sys.argv[4])
