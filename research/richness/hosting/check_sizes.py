"""Checks NEST at hex sizes the study did not test: thins well-visited hexes and compares the estimate with their full list.

Usage: python check_sizes.py COUNTS_DIR GROUP SIZE. This check was added after the study's protocol, so it is exploratory.
"""

import sys
import zlib
from pathlib import Path

import duckdb
import h3
import numpy as np
import pandas as pd

sys.path.append(str(Path(__file__).resolve().parent.parent))

from cells import RING_WEIGHTS
from neighbours import frescalo, nest

GROUPS = {'birds': 1, 'plants': 2, 'moths': 3}
VISITS_KEPT = (10, 30, 100)
HEXES, MINIMUM_VISITS, MINIMUM_SPECIES = 120, 300, 20
FINEST = 6


def load(folder: str, group: int, size: int) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Up to 120 well-visited hexes' species by visit, and the record counts of them and their neighbours."""
    database = duckdb.connect()
    database.execute("install h3 from community; load h3; set memory_limit = '6GB'")
    cell = 'cell' if size == FINEST else f'h3_cell_to_parent(cell, {size})'
    visits = database.execute(f"""with found as (select distinct {cell} cell, species, visit from '{folder}/visits.parquet' where grp = {group}),
        chosen as (select cell from found group by cell having count(distinct visit) >= {MINIMUM_VISITS}
            and count(distinct species) >= {MINIMUM_SPECIES} order by hash(cell) limit {HEXES})
        select found.* from found semi join chosen using (cell)""").df()
    around = pd.DataFrame({'cell': sorted({h3.str_to_int(near) for home in visits['cell'].unique() for near in h3.grid_disk(h3.int_to_str(home), 2)})})
    counts = database.execute(f"""select cell, species, sum(records)::double records from
        (select {cell} cell, species, records from '{folder}/counts6.parquet' where grp = {group}) semi join around using (cell)
        group by all""").df()
    return visits, counts


def neighbourhood_table(counts: dict, cell: int) -> tuple[pd.DataFrame, np.ndarray]:
    """Species by hex, with the hex itself first, and the neighbours' weights."""
    home = h3.int_to_str(cell)
    around = [(cell, 0)] + [(h3.str_to_int(near), ring) for ring in (1, 2) for near in h3.grid_ring(home, ring)]
    known = [(near, RING_WEIGHTS[ring]) for near, ring in around if near in counts]
    table = pd.concat([counts[near] for near, _ in known], axis=1).fillna(0)
    return table, np.array([weight for _, weight in known], float)


def check_hex(found: pd.DataFrame, table: pd.DataFrame, weights: np.ndarray, random: np.random.Generator) -> list[dict]:
    """The estimates after keeping only a few of a hex's visits."""
    rows = []
    for kept in VISITS_KEPT:
        chosen = random.choice(found['visit'].unique(), kept, replace=False)
        thinned = table.to_numpy(float).copy()
        thinned[:, 0] = found[found['visit'].isin(chosen)]['species'].value_counts().reindex(table.index).fillna(0)
        result = nest(thinned, weights)
        if result is not None:
            rows.append({'full': found['species'].nunique(), 'recorded': (thinned[:, 0] > 0).sum(), 'nest': result.richness,
                         'low': result.low, 'high': result.high, 'frescalo': frescalo(thinned, weights)})
    return rows


def main() -> None:
    """Prints the errors for one group and hex size."""
    folder, group, size = sys.argv[1], sys.argv[2], int(sys.argv[3])
    visits, rows = load(folder, GROUPS[group], size)
    counts = {cell: here.set_index('species')['records'] for cell, here in rows.groupby('cell')}
    random = np.random.default_rng(zlib.crc32(f'{group}{size}'.encode()))
    checked = []
    for cell, found in visits.groupby('cell'):
        checked += check_hex(found, *neighbourhood_table(counts, int(cell)), random)

    result = pd.DataFrame(checked)
    errors = {method: np.sqrt((np.log(result[method] / result['full']) ** 2).mean()) for method in ('nest', 'frescalo', 'recorded')}
    share_error = (result['recorded'] / result['nest'] - result['recorded'] / result['full']).abs()
    inside = ((result['full'] >= result['low']) & (result['full'] <= result['high'])).mean()
    print(f"{group}, size {size}: {visits['cell'].nunique()} hexes, " + ', '.join(f'{method} {error:.2f}' for method, error in errors.items())
          + f", estimate/full {np.exp(np.log(result['nest'] / result['full']).median()):.2f}, share error {share_error.median():.0%}, in range {inside:.0%}")


if __name__ == '__main__':
    main()
