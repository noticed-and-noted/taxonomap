"""Counts each species' records in every hexagon of Explore's grid, from GBIF's snapshot.

The grid's big hexagons aren't made of whole small ones, so records are counted by the hexagon they fall in at every
level at once, and bake.py adds up whichever level it needs.

Usage: python count.py SNAPSHOT OUTPUT_DIR   (resumable: a batch already counted is skipped)
"""

import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import duckdb

from grid import MACROS, MOST_LATITUDE, place_sql
from snapshot import REGION, parts_of

PARTS_PER_BATCH = 100
WORKERS = 3
ATTEMPTS = 4
RETRY_SECONDS = 10
FIRST_YEAR = 1990
# The smallest hexagons are 9 to 22 km wide where most records are, so a vaguer record could be in the wrong one.
MOST_UNCERTAIN_METRES = 10_000
LEVELS = (2, 3, 4, 5, 6)

PLACES = ', '.join(f'{place_sql(level)} as place{level}' for level in LEVELS)

COUNT = """copy (
    select {places}, kingdom, phylum, class, "order", family, genus, species, count(*)::uinteger as records
    from (
        select world_across(decimallongitude) as across, world_down(decimallatitude) as down, kingdom, phylum, class,
            "order", family, genus, specieskey as species
        from read_parquet({parts})
        where specieskey is not null and abs(decimallatitude) < {most_latitude} and year >= {first_year}
            and occurrencestatus = 'DETECTED' and basisofrecord not in ('FOSSIL_SPECIMEN', 'LIVING_SPECIMEN')
            and coalesce(coordinateuncertaintyinmeters, 0) <= {most_uncertain})
    group by all) to '{target}' (format parquet, compression zstd)"""


def connect(spill: Path) -> duckdb.DuckDBPyConnection:
    """A connection that can read the bucket and work out hexagons."""
    connection = duckdb.connect()
    connection.execute('install httpfs; load httpfs')
    connection.execute(MACROS)
    connection.execute(f"set s3_region='{REGION}'; set threads=8; set memory_limit='3GB'; set http_retries=8")
    connection.execute(f"set temp_directory='{spill}'")
    connection.execute('set enable_progress_bar=false; set preserve_insertion_order=false')
    return connection


def count_batch(parts: list[str], target: Path) -> str:
    """Counts one batch, trying again when the network fails."""
    started = time.time()
    partial = target.with_suffix('.partial')
    query = COUNT.format(
        places=PLACES,
        parts=parts,
        first_year=FIRST_YEAR,
        most_latitude=MOST_LATITUDE,
        most_uncertain=MOST_UNCERTAIN_METRES,
        target=partial,
    )
    for attempt in range(1, ATTEMPTS + 1):
        try:
            connect(target.parent.parent / 'spill').execute(query)
            break
        except duckdb.IOException:
            if attempt == ATTEMPTS:
                raise
            time.sleep(RETRY_SECONDS * attempt)
    partial.rename(target)
    return f'{target.name}: {time.time() - started:.0f} s'


def count_snapshot(snapshot: str, output: Path) -> None:
    """Counts every batch the output folder lacks."""
    output.mkdir(parents=True, exist_ok=True)
    parts = parts_of(snapshot)
    connect(output.parent / 'spill')  # Fetches the extension once, before the workers all ask for it.
    with ProcessPoolExecutor(WORKERS) as pool:
        waiting = []
        for first in range(0, len(parts), PARTS_PER_BATCH):
            target = output / f'{first:05d}.parquet'
            if not target.exists():
                waiting.append(pool.submit(count_batch, parts[first : first + PARTS_PER_BATCH], target))
        for batch in waiting:
            print(batch.result(), flush=True)


if __name__ == '__main__':
    count_snapshot(sys.argv[1], Path(sys.argv[2]))
