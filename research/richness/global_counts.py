"""Counts every species' records in every H3 resolution 5 cell on Earth, from the public GBIF snapshot.

Usage: python global_counts.py OUTPUT_DIR WORKER WORKERS   (resumable; one file per batch of snapshot parts)
"""

import os
import sys
import time

import duckdb

SNAPSHOT = 'https://gbif-open-data-eu-central-1.s3.eu-central-1.amazonaws.com/occurrence/2026-12-01/occurrence.parquet/'
PARTS, BATCH, ATTEMPTS = 10_139, 100, 4
FIRST_YEAR, MAXIMUM_UNCERTAINTY = 1990, 10_000


def count_batch(connection, first: int, target: str) -> None:
    """Writes one batch's species counts by cell."""
    parts = [f'{SNAPSHOT}{part:06d}' for part in range(first, min(first + BATCH, PARTS + 1))]
    connection.execute(f"""copy (
        select h3_latlng_to_cell(decimallatitude, decimallongitude, 5) cell, specieskey species,
            max(case when class = 'Aves' then 1 when phylum = 'Tracheophyta' then 2 when "order" = 'Lepidoptera' then 3
                else 0 end)::utinyint grp, count(*)::uinteger records
        from read_parquet({parts}) where specieskey is not null and decimallatitude is not null and year >= {FIRST_YEAR}
            and occurrencestatus = 'DETECTED' and basisofrecord not in ('FOSSIL_SPECIMEN', 'LIVING_SPECIMEN')
            and coalesce(coordinateuncertaintyinmeters, 0) <= {MAXIMUM_UNCERTAINTY}
        group by 1, 2) to '{target}.part' (format parquet, compression zstd)""")
    os.rename(f'{target}.part', target)


def main(output: str, worker: int, workers: int) -> None:
    """Runs this worker's share of the batches, retrying network failures."""
    connection = duckdb.connect()
    connection.execute("load httpfs; load h3; set s3_region='eu-central-1'; set threads=16; set memory_limit='5GB'")
    connection.execute(f"set enable_progress_bar=false; set http_retries=8; set temp_directory='{output}/spill{worker}'")
    for number, first in enumerate(range(1, PARTS + 1, BATCH)):
        target = f'{output}/counts{first:05d}.parquet'
        if number % workers != worker or os.path.exists(target):
            continue
        for _ in range(ATTEMPTS):
            started = time.time()
            try:
                count_batch(connection, first, target)
                print(first, round(time.time() - started, 1), 's', round(os.path.getsize(target) / 1e6, 1), 'MB', flush=True)
                break
            except duckdb.Error as problem:
                print(first, 'retrying:', str(problem)[:160], flush=True)
                time.sleep(5)


if __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]))
