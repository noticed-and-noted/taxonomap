"""Turns the extracted records of one region into de-duplicated species-by-visit tables.

Usage: python prepare_visits.py REGION RECORDS_DIR OUTPUT_DIR
"""

import sys

import duckdb

CELL_RESOLUTION = 5
SUBCELL_RESOLUTION = 7
FIRST_YEAR = 1990
GROUPS = """case when class = 'Aves' then 'birds' when phylum = 'Tracheophyta' then 'plants'
            when "order" = 'Lepidoptera' then 'moths' end"""
MAXIMUM_UNCERTAINTY = 10_000


def main(region: str, records: str, output: str) -> None:
    """Writes one row per species, visit and sub-cell, with the number of distinct records behind it."""
    connection = duckdb.connect()
    connection.execute("load h3; set threads=4; set memory_limit='10GB'; set preserve_insertion_order=false")
    connection.execute("set enable_progress_bar=false")
    connection.execute(f"set temp_directory='{output}/spill'")
    connection.execute(f"""
        copy (
            with places as (
                select {GROUPS} grp, species_key, datasetkey, d, year, month, lat, lon,
                    case when norec then hash(datasetkey) else rec end recorder
                from (select *, specieskey species_key from read_parquet('{records}/b*.parquet'))
                where region = '{region}' and d is not null and day is not null and year >= {FIRST_YEAR}
                    and coalesce(unc, 0) <= {MAXIMUM_UNCERTAINTY} and {GROUPS} is not null
            )
            select grp, species_key, datasetkey, d, year, recorder,
                h3_latlng_to_cell(lat, lon, {CELL_RESOLUTION}) cell,
                h3_latlng_to_cell(lat, lon, {SUBCELL_RESOLUTION}) subcell,
                count(distinct (round(lat, 3), round(lon, 3))) records
            from places group by all
        ) to '{output}/{region}.parquet' (format parquet, compression zstd)""")
    print(region, connection.execute(f"""select grp, count(*) visits, count(distinct cell) cells,
        count(distinct species_key) species from '{output}/{region}.parquet' group by 1""").fetchall())


if __name__ == '__main__':
    main(*sys.argv[1:4])
