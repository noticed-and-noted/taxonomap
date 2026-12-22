"""Packs one region's record counts into JSON for the browser prototype.

Usage: python prototype/prepare_region.py VISITS_PARQUET OUTPUT_DIR
Each row is one cell: its H3 name, its outline, its neighbours with their ring, and its species with their records.
"""

import json
import sys

import duckdb
import h3

GROUPS = ('birds', 'plants', 'moths')


def cell_rows(connection, path: str, group: str) -> list[tuple]:
    """Each cell's species numbers and record counts, with species numbered from 0."""
    return connection.execute(f"""with counts as (select cell, dense_rank() over (order by species_key) - 1 species,
            sum(records)::int records from '{path}' where grp = '{group}' group by cell, species_key)
        select cell, list(species order by species), list(records order by species) from counts group by cell order by cell""").fetchall()


def pack(rows: list[tuple]) -> list[dict]:
    """Adds geometry and neighbour positions; species numbers are stored as steps from the last one."""
    places = {h3.int_to_str(cell): number for number, (cell, _, _) in enumerate(rows)}
    packed = []
    for cell, species, records in rows:
        name = h3.int_to_str(cell)
        around = [[places[other], ring] for ring in (1, 2) for other in h3.grid_ring(name, ring) if other in places]
        steps = [current - previous for previous, current in zip([0, *species], species)]
        edge = [[round(longitude, 3), round(latitude, 3)] for latitude, longitude in h3.cell_to_boundary(name)]
        packed.append({'h': name, 'e': edge, 'n': around, 's': steps, 'r': records})
    return packed


def main(path: str, output: str) -> None:
    """Writes one file per group, a record per line."""
    connection = duckdb.connect()
    connection.execute("set threads=2; set memory_limit='3GB'")
    for group in GROUPS:
        lines = [json.dumps(row, separators=(',', ':')) for row in pack(cell_rows(connection, path, group))]
        with open(f'{output}/{group}.json', 'w', encoding='utf-8') as file:
            file.write('[' + ',\n'.join(lines) + ']')
        print(group, len(lines), 'cells')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
