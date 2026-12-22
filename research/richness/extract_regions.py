"""Copies the study regions' records out of the public GBIF snapshot.

Usage: python extract_regions.py OUTPUT_DIR WORKER WORKERS [FIRST_PART]   (resumable; FIRST_PART runs one batch only)
"""

import os
import sys
import time

import duckdb

from global_counts import ATTEMPTS, BATCH, PARTS, SNAPSHOT

# Latitude from and to, then longitude from and to.
REGIONS = {
    'sw_britain': (50.0, 52.7, -5.8, -1.8),
    'flanders': (50.65, 51.55, 2.5, 6.0),
    's_ontario': (42.0, 45.3, -82.0, -75.5),
    'w_cape': (-34.9, -32.5, 17.8, 21.5),
    'costa_rica': (8.0, 11.3, -86.0, -82.5),
    'kenya': (-2.6, 1.4, 34.0, 38.5),
}


def region_case() -> str:
    """SQL that names the region a record falls in."""
    boxes = [
        f"when decimallatitude between {south} and {north} and decimallongitude between {west} and {east} then '{name}'"
        for name, (south, north, west, east) in REGIONS.items()
    ]
    return f'case {" ".join(boxes)} end'


def extract_batch(connection, first: int, target: str) -> None:
    """Writes one batch's records; recorders' names are kept only as hashes."""
    parts = [f'{SNAPSHOT}{part:06d}' for part in range(first, min(first + BATCH, PARTS + 1))]
    connection.execute(f"""copy (select * from (
        select {region_case()} region, datasetkey, specieskey, kingdom, phylum, class, "order",
            decimallatitude lat, decimallongitude lon, coordinateuncertaintyinmeters unc,
            eventdate::date d, year, month, day, basisofrecord bor,
            hash(recordedby) rec, coalesce(len(recordedby), 0) = 0 norec
        from read_parquet({parts}) where specieskey is not null and decimallatitude is not null
            and occurrencestatus = 'DETECTED' and basisofrecord not in ('FOSSIL_SPECIMEN', 'LIVING_SPECIMEN')
        ) where region is not null) to '{target}.part' (format parquet, compression zstd)""")
    os.rename(f'{target}.part', target)


def main(output: str, worker: int, workers: int, only: int | None = None) -> None:
    """Runs this worker's share of the batches, retrying network failures."""
    connection = duckdb.connect()
    connection.execute("load httpfs; set s3_region='eu-central-1'; set threads=16; set memory_limit='5GB'")
    connection.execute('set enable_progress_bar=false; set http_retries=8; set preserve_insertion_order=false')
    starts = [only] if only else list(range(1, PARTS + 1, BATCH))[worker::workers]
    for first in starts:
        target = f'{output}/b{first:05d}.parquet'
        for _ in range(ATTEMPTS):
            if os.path.exists(target):
                break
            try:
                extract_batch(connection, first, target)
                print(first, round(os.path.getsize(target) / 1e6, 1), 'MB', flush=True)
            except duckdb.Error as problem:
                print(first, 'retrying:', str(problem)[:160], flush=True)
                time.sleep(5)


if __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]) if len(sys.argv) > 4 else None)
