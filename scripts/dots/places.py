"""Finds every distinct place with a record in one country, and how many records each has, from GBIF's snapshot.
Also how many of those are `exact`, not rounded to the middle of a grid square or vaguer.

Usage: python places.py PLACES_FILE [PART...]

PLACES_FILE is the Parquet file to write. The parts are the snapshot's own Parquet files; without any, all of the
newest snapshot's are read from GBIF's bucket. Prints the snapshot's date.
"""

import sys
import time
from pathlib import Path

import duckdb

sys.path.append(str(Path(__file__).resolve().parent.parent / 'richness'))

from snapshot import REGION, latest, parts_of  # noqa: E402

COUNTRY = 'GB'
PARTS_PER_BATCH = 500
ATTEMPTS = 4
RETRY_SECONDS = 10
# A place is a square this fine: 2^26 across the world, about 0.4 m in Britain. It is a finest tile's own step.
PLACE_BITS = 26
MOST_LATITUDE = 85.05
# Records at least this uncertain, in metres, aren't exact: a 1 km square's are given as 707 m, or sometimes 500 m.
LEAST_ROUNDED = 500
# What GBIF counts as a geospatial issue. Its own map leaves these records out, as Explore does.
ISSUES = ('ZERO_COORDINATE', 'COORDINATE_INVALID', 'COORDINATE_OUT_OF_RANGE', 'COUNTRY_COORDINATE_MISMATCH')

COUNT = f"""insert into places
    select floor((decimallongitude + 180) / 360 * {1 << PLACE_BITS})::uinteger as x,
        floor((0.5 - ln(tan(pi() / 4 + radians(decimallatitude) / 2)) / (2 * pi())) * {1 << PLACE_BITS})::uinteger as y,
        count(*)::uinteger as total,
        count(*) filter (coalesce(coordinateuncertaintyinmeters, 0) < {LEAST_ROUNDED})::uinteger as exact
    from read_parquet(?)
    where countrycode = '{COUNTRY}' and occurrencestatus = 'DETECTED' and abs(decimallatitude) < {MOST_LATITUDE}
        and decimallongitude >= -180 and decimallongitude < 180
        and not list_has_any(coalesce(issue, []), {list(ISSUES)})
    group by all"""


def connect(is_remote: bool) -> duckdb.DuckDBPyConnection:
    """A database with an empty table of places, able to read the bucket if asked."""
    connection = duckdb.connect()
    connection.execute('set enable_progress_bar=false; set preserve_insertion_order=false')
    if is_remote:
        connection.execute(f"install httpfs; load httpfs; set s3_region='{REGION}'; set http_retries=8; set threads=16")
    connection.execute('create table places (x uinteger, y uinteger, total uinteger, exact uinteger)')
    return connection


def count_batch(connection: duckdb.DuckDBPyConnection, parts: list[str]) -> None:
    """Counts some of the snapshot's files, trying again when the network fails."""
    for attempt in range(1, ATTEMPTS + 1):
        try:
            connection.execute(COUNT, [parts])
            return
        except duckdb.IOException:
            if attempt == ATTEMPTS:
                raise
            time.sleep(RETRY_SECONDS * attempt)


def find_places(target: str, parts: list[str], is_remote: bool) -> None:
    """Counts every file, then adds up the places they share."""
    started = time.time()
    connection = connect(is_remote)
    for first in range(0, len(parts), PARTS_PER_BATCH):
        count_batch(connection, parts[first : first + PARTS_PER_BATCH])
        print(f'{time.time() - started:.0f}s {first + PARTS_PER_BATCH} files', file=sys.stderr, flush=True)
    connection.execute(
        f"""copy (select x, y, sum(total)::uinteger as total, sum(exact)::uinteger as exact from places group by all)
        to '{target}' (format parquet, compression zstd)"""
    )


if __name__ == '__main__':
    target_file, *given_parts = sys.argv[1:]
    date = latest()
    find_places(target_file, given_parts or parts_of(date), not given_parts)
    sys.stdout.write(date)
