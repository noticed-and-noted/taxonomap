"""Recounts the GBIF snapshot by species and hex, tagging each record with the cleaning rules it breaks.

Usage: python count_flagged.py OUTPUT_DIR WORKER WORKERS [BATCHES], then python count_flagged.py OUTPUT_DIR merge.
Run reference_points.py first. A stopped worker can be restarted. Nothing is dropped here, so rules can be compared later:
`broken` adds up 1 (one decimal place or fewer), 2 (default uncertainty), 4 (equal coordinates) and the rules in
reference_points.py.
"""

import os
import sys
from pathlib import Path

import duckdb

sys.path.append(str(Path(__file__).resolve().parent.parent / 'hosting'))

from count_snapshot import BATCH, FILES, GROUP, RECORDER, SNAPSHOT, USABLE, VISIT_AREAS

DEFAULT_UNCERTAINTIES = (301, 3036, 999, 9999)
COARSE = ' or '.join(f'abs({axis} * 10 - round({axis} * 10)) < 1e-6' for axis in ('decimallatitude', 'decimallongitude'))
METRES_APART = """2 * 6371008.8 * asin(least(1, sqrt(pow(sin(radians(place.latitude - decimallatitude) / 2), 2)
    + cos(radians(decimallatitude)) * cos(radians(place.latitude)) * pow(sin(radians(place.longitude - decimallongitude) / 2), 2))))"""


def count_batch(database: duckdb.DuckDBPyConnection, first: int, output: str) -> None:
    """Writes one batch of files' counts, and the visits in the sampled areas."""
    files = [f'{SNAPSHOT}{number:06d}' for number in range(first, min(first + BATCH, FILES + 1))]
    database.execute(f"""create or replace temp table counted as
        with usable as (select decimallatitude, decimallongitude, h3_latlng_to_cell(decimallatitude, decimallongitude, 6) cell,
                (hash(specieskey) % 4294967296)::uinteger species, ({GROUP})::utinyint grp, ({COARSE})::utinyint
                    + 2 * (coalesce(coordinateuncertaintyinmeters, 0) in {DEFAULT_UNCERTAINTIES})::utinyint
                    + 4 * (abs(decimallatitude) = abs(decimallongitude))::utinyint broken,
                case when {VISIT_AREAS} then (hash(eventdate::date, {RECORDER}) % 4294967296)::uinteger end visit
            from read_parquet({files}) where {USABLE} and ({GROUP}) > 0)
        select cell, species, grp, visit, (broken + coalesce(list_sum(list_distinct(list_transform(list_filter(near,
            lambda place: {METRES_APART} <= place.metres), lambda place: place.rule))), 0))::utinyint broken, count(*)::uinteger records
        from usable left join places using (cell) group by all""")
    database.execute(f"""copy (select distinct cell, species, grp, visit, broken from counted where visit is not null)
        to '{output}/visits-{first:05d}.parquet' (format parquet)""")
    unfinished = f'{output}/counts-{first:05d}.tmp'
    database.execute(f"""copy (select cell, species, grp, broken, sum(records)::uinteger records from counted group by all)
        to '{unfinished}' (format parquet)""")
    os.rename(unfinished, f'{output}/counts-{first:05d}.parquet')


def merge(output: str) -> None:
    """Joins the batches into one file of counts and one of visits."""
    database = duckdb.connect()
    database.execute(f"set memory_limit = '9GB'; set temp_directory = '{output}/spill'")
    database.execute(f"""copy (select cell, species, any_value(grp) grp, broken, sum(records)::uinteger records
        from '{output}/counts-*.parquet' group by cell, species, broken) to '{output}/counts6.parquet' (format parquet)""")
    database.execute(f"copy (select distinct * from '{output}/visits-*.parquet') to '{output}/visits.parquet' (format parquet)")


def main() -> None:
    """Counts this worker's share of the batches that are not done yet, or merges them all."""
    if sys.argv[2] == 'merge':
        merge(sys.argv[1])
        return

    output, worker, workers = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    limit = int(sys.argv[4]) if len(sys.argv) > 4 else None
    database = duckdb.connect()
    database.execute("install httpfs; load httpfs; install h3 from community; load h3; set memory_limit = '4GB'; set threads = 8")
    database.execute(f"""create temp table places as select cell, list(struct_pack(latitude, longitude, metres, rule)) near
        from '{output}/places.parquet' group by cell""")
    for first in list(range(1, FILES + 1, BATCH))[worker::workers][:limit]:
        if not os.path.exists(f'{output}/counts-{first:05d}.parquet'):
            count_batch(database, first, output)


if __name__ == '__main__':
    main()
