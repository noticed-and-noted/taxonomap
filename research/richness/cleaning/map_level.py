"""Estimates every size-5 hex on Earth from counts cleaned to one level.

Usage: python map_level.py COUNTS_DIR GROUP LEVEL, with COUNTS_DIR from count_flagged.py and LEVEL none, coordinates or all.
Writes to COUNTS_DIR/LEVEL/, in the layout global_map.py uses.
"""

import os
import sys
from pathlib import Path

import duckdb

sys.path.append(str(Path(__file__).resolve().parent.parent))

import global_map
from compare_sizes import LEVELS


def main(folder: str, group: str, level: str) -> None:
    """Writes the cleaned counts, then hands them to global_map.py."""
    output = f'{folder}/{level}'
    os.makedirs(output, exist_ok=True)
    database = duckdb.connect()
    database.execute("install h3 from community; load h3; set memory_limit = '6GB'")
    database.execute(f"""copy (select h3_cell_to_parent(cell, 5) cell, species, sum(records)::uinteger records
        from '{folder}/counts6.parquet' where grp = {global_map.GROUP_CODES[group]} and broken & {LEVELS[level]} = 0
        group by all order by cell, species) to '{output}/{group}-counts.parquet' (format parquet, compression zstd)""")
    global_map.main(folder, output, group)


if __name__ == '__main__':
    main(*sys.argv[1:4])
