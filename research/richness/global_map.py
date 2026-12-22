"""Runs NEST on every H3 resolution 5 cell with records, from global_counts.py's output.

Usage: python global_map.py COUNTS_DIR OUTPUT_DIR GROUP   (GROUP is birds, plants or moths)
"""

import os
import sys
import time
from multiprocessing import Pool

import duckdb
import h3
import numpy as np
import pandas as pd

import neighbours
from cells import NEIGHBOUR_RINGS, RING_WEIGHTS

GROUP_CODES = {'birds': 1, 'plants': 2, 'moths': 3}
WORKERS = 4
_table: dict[str, np.ndarray] = {}


def merge(counts: str, merged: str, group: str) -> None:
    """Adds up the batches into one file, sorted by cell: the file a map would be served from."""
    connection = duckdb.connect()
    connection.execute(f"set threads=4; set memory_limit='8GB'; set enable_progress_bar=false; set temp_directory='{merged}.spill'")
    connection.execute(f"""copy (
        select cell, (hash(species) % 4294967296)::uinteger species, sum(records)::uinteger records
        from read_parquet('{counts}/counts*.parquet') where grp = {GROUP_CODES[group]}
        group by all order by cell, species) to '{merged}' (format parquet, compression zstd)""")
    print(group, 'counts', round(os.path.getsize(merged) / 1e6), 'MB', flush=True)


def load(merged: str) -> None:
    """Reads one group's counts into memory shared by the workers."""
    rows = duckdb.connect().execute(f"select cell, species, records::float records from '{merged}'").fetchnumpy()
    cells, starts = np.unique(rows['cell'], return_index=True)
    starts = np.append(starts, len(rows['cell']))
    _table.update(cells=cells.astype(np.uint64), starts=starts, species=rows['species'], records=rows['records'])


def find(cell: int) -> slice | None:
    """Where a cell's rows are, if it has any."""
    position = np.searchsorted(_table['cells'], np.uint64(cell))
    if position == len(_table['cells']) or int(_table['cells'][position]) != cell:
        return None
    return slice(_table['starts'][position], _table['starts'][position + 1])


def surrounding_counts(cell: int) -> tuple[np.ndarray, np.ndarray]:
    """Records per species in a cell (first column) and its recorded neighbours, with distance weights."""
    name, columns, weights = h3.int_to_str(cell), [find(cell)], [RING_WEIGHTS[0]]
    for ring in range(1, NEIGHBOUR_RINGS + 1):
        for other in set(h3.grid_disk(name, ring)) - set(h3.grid_disk(name, ring - 1)):
            rows = find(h3.str_to_int(other))
            if rows is not None:
                columns.append(rows)
                weights.append(RING_WEIGHTS[ring])
    species, places = np.unique(np.concatenate([_table['species'][rows] for rows in columns]), return_inverse=True)
    table, start = np.zeros((len(species), len(columns))), 0
    for number, rows in enumerate(columns):
        size = rows.stop - rows.start
        table[places[start : start + size], number] = _table['records'][rows]
        start += size
    return table, np.array(weights)


def estimate(cell: int) -> tuple:
    """One output row: the cell, its recorded species and records, and NEST's estimate with its interval."""
    rows = find(cell)
    observed, records = rows.stop - rows.start, float(_table['records'][rows].sum())
    if observed < neighbours.NestSettings.minimum_species:
        return cell, observed, records, np.nan, np.nan, np.nan
    result = neighbours.nest(*surrounding_counts(cell))
    if result is None:
        return cell, observed, records, np.nan, np.nan, np.nan
    return cell, observed, records, result.richness, result.low, result.high


def main(counts: str, output: str, group: str) -> None:
    """Estimates every cell and reports the time and size."""
    merged = f'{output}/{group}-counts.parquet'
    if not os.path.exists(merged):
        merge(counts, merged, group)
    load(merged)
    started = time.time()
    with Pool(WORKERS) as pool:
        rows = pool.map(estimate, [int(cell) for cell in _table['cells']], chunksize=200)
    table = pd.DataFrame(rows, columns=['cell', 'observed', 'records', 'estimate', 'low', 'high'])
    table.astype({'cell': 'uint64'}).to_parquet(f'{output}/{group}.parquet', compression='zstd')
    print(f'{group}: {len(table)} cells, {table["estimate"].notna().sum()} estimated, {time.time() - started:.0f} s')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3])
