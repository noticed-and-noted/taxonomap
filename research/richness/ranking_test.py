"""Asks how well each method ranks cells by richness when their effort differs, as it does on a map.

Usage: python ranking_test.py VISITS_DIR THINNING_CSV OUTPUT_CSV REGION [REGION ...]
"""

import sys
import zlib

import numpy as np
import pandas as pd

from cells import load_group, thin
from diversity import hill_number, richness_at_coverage

TARGETS = (0.5, 0.7)
VISIT_LEVELS = (10, 30, 100)
METHODS = ['observed', 'chao2', 'ice', 'jack1_p', 'frescalo', 'occupancy', 'neighbour_level', 'nest']
REPEATS = 200
MINIMUM_CELLS = 10


def standardise(folder: str, tested: pd.DataFrame) -> pd.DataFrame:
    """Hill numbers and fixed-coverage richness for each tested cell at each effort level."""
    rows = []
    for (region, group), chosen in tested.groupby(['region', 'group']):
        cells = load_group(f'{folder}/{region}.parquet', group)
        for name in chosen['cell'].unique():
            generator = np.random.default_rng(zlib.crc32(name.encode()))
            for visits in VISIT_LEVELS:
                sample = thin(cells[name], visits, 'recorders', generator).sample()
                row = {'cell': name, 'group': group, 'visits': visits}
                row |= {f'coverage {target:.0%}': richness_at_coverage(sample, target) for target in TARGETS}
                rows.append(row | {'hill 1': hill_number(sample, 1), 'hill 2': hill_number(sample, 2)})
    return pd.DataFrame(rows)


def rank_agreement(table: pd.DataFrame, methods: list[str]) -> pd.Series:
    """Mean Spearman correlation with the truth when every cell has a randomly chosen effort."""
    generator, results = np.random.default_rng(1), []
    for _ in range(REPEATS):
        order = table.iloc[generator.permutation(len(table))]
        drawn = order.drop_duplicates('cell')
        results.append({name: drawn[name].corr(drawn['truth'], method='spearman') for name in methods})
    return pd.DataFrame(results).mean()


def main(folder: str, thinning: str, output: str, regions: list[str]) -> None:
    """Prints the rank agreement of every method for each region and group."""
    tested = pd.read_csv(thinning)
    tested = tested[tested['region'].isin(regions) & (tested['mode'] == 'recorders') & (tested['around'] == 'as recorded')]
    table = tested.merge(standardise(folder, tested), on=['cell', 'group', 'visits'])
    methods = [*METHODS, *(f'coverage {target:.0%}' for target in TARGETS), 'hill 1', 'hill 2']
    print('Share with a value:', table[methods].notna().mean().round(2).to_dict())
    groups = {key: rows for key, rows in table.groupby(['region', 'group']) if rows['cell'].nunique() >= MINIMUM_CELLS}
    scores = pd.DataFrame({key: rank_agreement(rows, methods) for key, rows in groups.items()}).T
    scores.to_csv(output)
    print(scores.round(2).T.to_string(), '\n', scores.mean().sort_values(ascending=False).round(3).to_string())


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:])
