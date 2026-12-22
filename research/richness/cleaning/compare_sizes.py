"""Repeats hosting/check_sizes.py under three levels of cleaning, on the same hexes each time.

Usage: python compare_sizes.py COUNTS_DIR GROUP SIZE, with COUNTS_DIR from count_flagged.py. Exploratory.
"""

import sys
import zlib
from pathlib import Path

import duckdb
import h3
import numpy as np
import pandas as pd

sys.path.append(str(Path(__file__).resolve().parent.parent / 'hosting'))

from check_sizes import FINEST, GROUPS, HEXES, MINIMUM_SPECIES, MINIMUM_VISITS, check_hex, neighbourhood_table

# The rules each level applies, as the sum of their tags in count_flagged.py.
LEVELS = {'none': 0, 'coordinates': 1 + 2 + 4, 'all': 127}
RESAMPLES = 1000


def load(folder: str, group: int, size: int) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Species by visit in hexes that are well visited at every level, and record counts of them and their neighbours."""
    database = duckdb.connect()
    database.execute("install h3 from community; load h3; set memory_limit = '4GB'")
    cell = 'cell' if size == FINEST else f'h3_cell_to_parent(cell, {size})'
    visits = database.execute(f"""with found as (select distinct {cell} cell, species, visit, broken from '{folder}/visits.parquet' where grp = {group}),
        chosen as (select cell from found where broken = 0 group by cell having count(distinct visit) >= {MINIMUM_VISITS}
            and count(distinct species) >= {MINIMUM_SPECIES} order by hash(cell) limit {HEXES})
        select found.* from found semi join chosen using (cell)""").df()
    around = pd.DataFrame({'cell': sorted({h3.str_to_int(near) for home in visits['cell'].unique() for near in h3.grid_disk(h3.int_to_str(home), 2)})})
    counts = database.execute(f"""select cell, species, broken, sum(records)::double records from
        (select {cell} cell, species, broken, records from '{folder}/counts6.parquet' where grp = {group}) semi join around using (cell)
        group by all""").df()
    return visits, counts


def check_level(visits: pd.DataFrame, rows: pd.DataFrame, rules: int, seed: int) -> pd.DataFrame:
    """Every thinned estimate at one level of cleaning."""
    visits = visits[(visits['broken'] & rules) == 0][['cell', 'species', 'visit']].drop_duplicates()
    rows = rows[(rows['broken'] & rules) == 0].groupby(['cell', 'species'], as_index=False)['records'].sum()
    counts = {cell: here.set_index('species')['records'] for cell, here in rows.groupby('cell')}
    checked = []
    for cell, found in visits.groupby('cell'):
        random = np.random.default_rng([seed, int(cell)])
        checked += [{'cell': cell, **row} for row in check_hex(found, *neighbourhood_table(counts, int(cell)), random)]
    return pd.DataFrame(checked).assign(miss=lambda table: np.log(table['nest'] / table['full']) ** 2)


def change_range(before: pd.DataFrame, after: pd.DataFrame) -> np.ndarray:
    """A 95% interval for the relative change in error, from resampling hexes."""
    sums = [table.groupby('cell')['miss'].agg(['sum', 'count']) for table in (before, after)]
    cells = sums[0].index.intersection(sums[1].index)
    picks = np.random.default_rng(0).integers(0, len(cells), (RESAMPLES, len(cells)))
    errors = [np.sqrt(table.loc[cells, 'sum'].to_numpy()[picks].sum(1) / table.loc[cells, 'count'].to_numpy()[picks].sum(1)) for table in sums]
    return np.percentile(errors[1] / errors[0] - 1, [2.5, 97.5])


def main() -> None:
    """Prints one line for each level of cleaning."""
    folder, group, size = sys.argv[1], sys.argv[2], int(sys.argv[3])
    visits, rows = load(folder, GROUPS[group], size)
    results = {level: check_level(visits, rows, rules, zlib.crc32(f'{group}{size}'.encode())) for level, rules in LEVELS.items()}
    for level, result in results.items():
        error, low_high = np.sqrt(result['miss'].mean()), change_range(results['none'], result)
        share_error = (result['recorded'] / result['nest'] - result['recorded'] / result['full']).abs().median()
        inside = ((result['full'] >= result['low']) & (result['full'] <= result['high'])).mean()
        print(f"{group} {size} {level:11}: {result['cell'].nunique()} hexes, full list {result.groupby('cell')['full'].first().median():.0f}, "
              f"error {error:.3f} (change {low_high[0]:+.1%} to {low_high[1]:+.1%}), estimate/full "
              f"{np.exp(np.log(result['nest'] / result['full']).median()):.2f}, share error {share_error:.1%}, in range {inside:.0%}")


if __name__ == '__main__':
    main()
