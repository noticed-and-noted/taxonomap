"""Counts species by hex in one pass over the public GBIF snapshot, with two samples of areas in more detail.

Usage: python count_snapshot.py OUTPUT_DIR WORKER WORKERS [BATCHES], then python count_snapshot.py OUTPUT_DIR merge.
A stopped worker can be restarted and carries on where it left off.
Each worker needs about 4 GB of memory.
"""

import os
import sys

import duckdb

SNAPSHOT = 'https://gbif-open-data-eu-central-1.s3.eu-central-1.amazonaws.com/occurrence/2026-12-01/occurrence.parquet/'
FILES = 10_139
BATCH = 100
GROUP = """case when class = 'Aves' then 1 when phylum = 'Tracheophyta' then 2 when "order" = 'Lepidoptera' then 3 else 0 end"""
USABLE = """specieskey is not null and decimallatitude is not null and "year" >= 1990 and occurrencestatus = 'DETECTED'
    and basisofrecord not in ('FOSSIL_SPECIMEN', 'LIVING_SPECIMEN') and coalesce(coordinateuncertaintyinmeters, 0) <= 10000"""


# Areas are H3 size-3 cells: one in 16 is counted by year, and one in 64 by visit (one recorder, one day, one hex).
YEAR_AREAS = 'hash(h3_cell_to_parent(cell, 3)) % 16 = 0'
VISIT_AREAS = 'hash(h3_latlng_to_cell(decimallatitude, decimallongitude, 3)) % 64 = 0'
RECORDER = 'case when len(recordedby) > 0 then recordedby::varchar else datasetkey::varchar end'


def count_batch(database: duckdb.DuckDBPyConnection, first: int, output: str) -> None:
    """Writes one batch of files' counts: `counts-*.parquet` for every hex, `years-*` and `visits-*` for the samples."""
    files = [f'{SNAPSHOT}{number:06d}' for number in range(first, min(first + BATCH, FILES + 1))]
    database.execute(f"""create or replace temp table counted as
        select h3_latlng_to_cell(decimallatitude, decimallongitude, 6) cell, (hash(specieskey) % 4294967296)::uinteger species,
            ({GROUP})::utinyint grp, "year"::usmallint y, count(*)::uinteger n,
            case when {VISIT_AREAS} then (hash(eventdate::date, {RECORDER}) % 4294967296)::uinteger end visit
        from read_parquet({files}) where {USABLE} group by all""")
    database.execute(f"""copy (select h3_cell_to_parent(cell, 5) cell, species, grp, y, sum(n)::uinteger n from counted
        where {YEAR_AREAS} group by all) to '{output}/years-{first:05d}.parquet' (format parquet)""")
    database.execute(f"""copy (select distinct cell, species, grp, visit from counted where visit is not null)
        to '{output}/visits-{first:05d}.parquet' (format parquet)""")
    unfinished = f'{output}/counts-{first:05d}.tmp'
    database.execute(f"""copy (select cell, species, grp, max(y) latest, sum(n)::uinteger records from counted
        group by all) to '{unfinished}' (format parquet)""")
    os.rename(unfinished, f'{output}/counts-{first:05d}.parquet')


def sample_records(database: duckdb.DuckDBPyConnection, output: str) -> None:
    """Copies the columns a table of single records would need, from one file in 100, to measure its size."""
    files = [f'{SNAPSHOT}{number:06d}' for number in range(BATCH // 2, FILES, BATCH)]
    database.execute(f"""copy (select h3_latlng_to_cell(decimallatitude, decimallongitude, 8) cell,
            (hash(specieskey) % 4294967296)::uinteger species, ({GROUP})::utinyint grp, "year"::usmallint "year",
            date_diff('day', date '1900-01-01', eventdate::date)::int d,
            (hash(recordedby::varchar) % 4294967296)::uinteger recorder, (hash(datasetkey) % 4294967296)::uinteger dataset
        from read_parquet({files}) where specieskey is not null and decimallatitude is not null and occurrencestatus = 'DETECTED')
        to '{output}/slim.parquet' (format parquet)""")


def merge(output: str) -> None:
    """Joins the batches into the files that clickhouse.sql and check_sizes.py read."""
    database = duckdb.connect()
    database.execute(f"install httpfs; load httpfs; install h3 from community; load h3; set memory_limit = '9GB'; set temp_directory = '{output}/spill'")
    database.execute(f"""copy (select cell, species, any_value(grp) grp, max(latest) latest, sum(records)::uinteger records
        from '{output}/counts-*.parquet' group by cell, species) to '{output}/counts6.parquet' (format parquet)""")
    database.execute(f"""copy (select cell, species, grp, y, sum(n)::uinteger n from '{output}/years-*.parquet' group by all)
        to '{output}/years.parquet' (format parquet)""")
    database.execute(f"copy (select distinct * from '{output}/visits-*.parquet') to '{output}/visits.parquet' (format parquet)")
    sample_records(database, output)


def main() -> None:
    """Counts this worker's share of the batches that are not done yet, or merges them all."""
    if sys.argv[2] == 'merge':
        merge(sys.argv[1])
        return

    output, worker, workers = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    limit = int(sys.argv[4]) if len(sys.argv) > 4 else None
    database = duckdb.connect()
    database.execute("install httpfs; load httpfs; install h3 from community; load h3; set memory_limit = '4GB'")
    for first in list(range(1, FILES + 1, BATCH))[worker::workers][:limit]:
        if not os.path.exists(f'{output}/counts-{first:05d}.parquet'):
            count_batch(database, first, output)


if __name__ == '__main__':
    main()
