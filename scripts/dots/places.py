"""Finds every distinct place with a record in the world, and how many records each has, from GBIF's snapshot.
Also how many of those are `exact`, not rounded to the middle of a grid square or vaguer. A place's records are counted
apart for each `kind` of life, so that each group the site can filter by has dots of its own.

Usage: python places.py PLACES_DIR [PART...]

PLACES_DIR gets a folder of Parquet files, `piece=0` and up, for each piece of the world: whole zoom PIECE_ZOOM tiles,
dealt out so that the pieces are of a size. The parts are the snapshot's own Parquet files; without any, all of the
newest snapshot's are read from GBIF's bucket, about 45 GB. A run that stops picks up at the batch it had reached. A
place may be in several of a piece's files, once for each batch. Prints the snapshot's date.
"""

import shutil
import sys
import time
from pathlib import Path

import duckdb

sys.path.append(str(Path(__file__).resolve().parent.parent / 'richness'))

from snapshot import REGION, latest, parts_of  # noqa: E402

PARTS_PER_BATCH = 250
ATTEMPTS = 4
RETRY_SECONDS = 10
# A place is a square this fine: 2^26 across the world, about 0.4 m in Britain. It is a finest tile's own step.
PLACE_BITS = 26
MOST_LATITUDE = 85.05
# Records at least this uncertain, in metres, aren't exact: a 1 km square's are given as 707 m, or sometimes 500 m.
LEAST_ROUNDED = 500
# Tiles from this zoom up are baked from one piece alone.
PIECE_ZOOM = 8
PIECES = 128
# What GBIF counts as a geospatial issue. Its own map leaves these records out, as Explore does.
ISSUES = ('ZERO_COORDINATE', 'COORDINATE_INVALID', 'COORDINATE_OUT_OF_RANGE', 'COUNTRY_COORDINATE_MISMATCH')

# The kinds of life counted apart: the What filter's quick groups on the site, by the snapshot's names. A record is of the
# first kind that fits, and of none, 0, when none does. Mosses are apart from the other plants, whose group has both.
KINDS = {
    'mosses': "phylum = 'Bryophyta'",
    'plants': "kingdom = 'Plantae'",
    'fungi': "kingdom = 'Fungi'",
    'molluscs': "phylum = 'Mollusca'",
    'birds': "class = 'Aves'",
    'mammals': "class = 'Mammalia'",
    'reptiles': "class = 'Reptilia'",
    'amphibians': "class = 'Amphibia'",
    # The ray-finned fishes, a class of their own on the site.
    'fish': "class in ('Teleostei', 'Holostei', 'Chondrostei', 'Cladistii')",
    'insects': "class = 'Insecta'",
    'arachnids': "class = 'Arachnida'",
    'crustaceans': "class = 'Malacostraca'",
}
KIND_NUMBERS = {name: number for number, name in enumerate(KINDS, 1)}
KIND = f"case {' '.join(f'when {test} then {KIND_NUMBERS[name]}' for name, test in KINDS.items())} else 0 end"

PIECE_SHIFT = PLACE_BITS - PIECE_ZOOM
COUNT = f"""with places as (
        select floor((decimallongitude + 180) / 360 * {1 << PLACE_BITS})::uinteger as x,
            floor((0.5 - ln(tan(pi() / 4 + radians(decimallatitude) / 2)) / (2 * pi())) * {1 << PLACE_BITS})::uinteger
                as y,
            ({KIND})::utinyint as kind,
            count(*)::uinteger as total,
            count(*) filter (coalesce(coordinateuncertaintyinmeters, 0) < {LEAST_ROUNDED})::uinteger as exact
        from read_parquet($parts)
        where occurrencestatus = 'DETECTED' and abs(decimallatitude) < {MOST_LATITUDE}
            and decimallongitude >= -180 and decimallongitude < 180
            and not list_has_any(coalesce(issue, []), {list(ISSUES)})
        group by all)
    select *, (hash(x >> {PIECE_SHIFT}, y >> {PIECE_SHIFT}) % {PIECES})::integer as piece from places"""


def connect(is_remote: bool, scratch: Path) -> duckdb.DuckDBPyConnection:
    """A database able to read the bucket if asked, that spills to a folder of its own."""
    connection = duckdb.connect()
    connection.execute('set enable_progress_bar=false; set preserve_insertion_order=false')
    connection.execute(f"set temp_directory='{scratch}'")
    if is_remote:
        connection.execute(f"install httpfs; load httpfs; set s3_region='{REGION}'; set http_retries=8; set threads=16")
    return connection


def count_batch(connection: duckdb.DuckDBPyConnection, parts: list[str], batch: Path) -> None:
    """Counts some of the snapshot's files into a folder, trying again when the network fails."""
    for attempt in range(1, ATTEMPTS + 1):
        shutil.rmtree(batch, ignore_errors=True)
        try:
            connection.execute(
                f"copy ({COUNT}) to '{batch}' (format parquet, partition_by (piece), compression zstd)", {'parts': parts}
            )
            return
        except duckdb.IOException:
            if attempt == ATTEMPTS:
                raise
            time.sleep(RETRY_SECONDS * attempt)


def deal(batch: Path, target: Path) -> None:
    """Moves a batch's files into the pieces' folders. Moving them again after a stop changes nothing."""
    for file in batch.glob('piece=*/*.parquet'):
        piece = target / file.parent.name
        piece.mkdir(exist_ok=True)
        file.rename(piece / f'{batch.name}-{file.name}')


def find_places(target: Path, parts: list[str], is_remote: bool) -> None:
    """Counts every file in batches, noting each one done."""
    started = time.time()
    working = target / 'working'
    working.mkdir(parents=True, exist_ok=True)
    done = target / 'batches-done'
    first_batch = int(done.read_text()) if done.exists() else 0
    connection = connect(is_remote, working / 'spill')
    batches = range(0, len(parts), PARTS_PER_BATCH)
    for number, first in list(enumerate(batches))[first_batch:]:
        # What a stopped run had moved of this batch is counted again.
        for left_over in target.glob(f'piece=*/{number:04}-*'):
            left_over.unlink()
        batch = working / f'{number:04}'
        count_batch(connection, parts[first : first + PARTS_PER_BATCH], batch)
        deal(batch, target)
        done.write_text(str(number + 1))
        print(f'{time.time() - started:.0f}s batch {number + 1} of {len(batches)}', file=sys.stderr, flush=True)
    shutil.rmtree(working)


def snapshot_of(target: Path) -> str:
    """The snapshot a folder of places is from: the newest, unless a run has begun on another."""
    note = target / 'snapshot'
    if not note.exists():
        target.mkdir(parents=True, exist_ok=True)
        note.write_text(latest())
    return note.read_text()


if __name__ == '__main__':
    target_dir, *given_parts = sys.argv[1:]
    date = snapshot_of(Path(target_dir))
    find_places(Path(target_dir), given_parts or parts_of(date), not given_parts)
    sys.stdout.write(date)
