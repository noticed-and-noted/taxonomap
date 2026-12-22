"""Asks whether NEST needs visits, or whether months or plain record counts, which are cheaper to serve, will do.

Usage: python input_test.py VISITS_DIR OUTPUT_CSV REGION [REGION ...]
"""

import sys
import zlib

import duckdb
import h3
import numpy as np
import pandas as pd

import neighbours
from cells import NEIGHBOUR_RINGS, RING_WEIGHTS

GROUPS = ('birds', 'plants', 'moths')
CELLS_PER_GROUP = 20
VISIT_LEVELS = (10, 30, 100)
COUNTS = {'visits': 'count(distinct (d, recorder))', 'months': 'count(distinct (year, month(d)))', 'records': 'sum(records)'}


def pick_cells(connection, path: str, group: str) -> list[tuple[int, int]]:
    """Heavily visited cells with their number of species."""
    return connection.execute(f"""select cell, count(distinct species_key) from '{path}' where grp = '{group}'
        group by cell having count(distinct (d, recorder)) >= 300 and count(distinct species_key) >= 40
        order by hash(cell) limit {CELLS_PER_GROUP}""").fetchall()


def species_counts(connection, path: str, group: str, cells: list[int], visits: int | None, seed: int) -> pd.DataFrame:
    """Each species' visits, months and records in each cell, keeping only some random visits when asked."""
    limit = f'qualify dense_rank() over (order by hash(d, recorder, {seed})) <= {visits}' if visits else ''
    columns = ', '.join(f'{expression} as {name}' for name, expression in COUNTS.items())
    return connection.execute(f"""with kept as (select * from '{path}' where grp = '{group}'
        and cell in ({','.join(map(str, cells))}) {limit}) select cell, species_key, {columns} from kept group by all""").df()


def test_cell(connection, path: str, group: str, cell: int, seed: int) -> list[dict]:
    """NEST's estimate from each kind of count, at each level of thinning."""
    name = h3.int_to_str(cell)
    rings = {h3.str_to_int(other): ring for ring in range(1, NEIGHBOUR_RINGS + 1) for other in h3.grid_ring(name, ring)}
    around = species_counts(connection, path, group, list(rings), None, seed)
    rows = []
    for visits in VISIT_LEVELS:
        both = pd.concat([species_counts(connection, path, group, [cell], visits, seed), around])
        row = {'visits': visits}
        for kind in COUNTS:
            table = both.pivot_table(index='species_key', columns='cell', values=kind, aggfunc='sum', fill_value=0)
            table = table[[cell, *(other for other in table.columns if other != cell)]]
            weights = np.array([RING_WEIGHTS[rings.get(int(other), 0)] for other in table.columns])
            result = neighbours.nest(table.to_numpy(dtype=float), weights)
            row[kind] = result.richness if result else np.nan
        rows.append(row)
    return rows


def main(folder: str, output: str, regions: list[str]) -> None:
    """Runs every region and group and prints the error of each input."""
    connection, rows = duckdb.connect(), []
    connection.execute("set threads=3; set memory_limit='5GB'; set enable_progress_bar=false")
    for region in regions:
        path = f'{folder}/{region}.parquet'
        for group in GROUPS:
            for cell, truth in pick_cells(connection, path, group):
                labels = {'region': region, 'group': group, 'cell': cell, 'truth': truth}
                rows += [labels | row for row in test_cell(connection, path, group, cell, zlib.crc32(str(cell).encode()))]
    table = pd.DataFrame(rows).dropna()
    table.to_csv(output, index=False)
    errors = np.log(table[list(COUNTS)].div(table['truth'], axis=0)) ** 2
    print(np.sqrt(errors.groupby([table['region'], table['group']]).mean()).round(3))
    print(np.sqrt(errors.groupby([table['region'], table['group']]).mean()).mean().round(3).to_dict())


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3:])
