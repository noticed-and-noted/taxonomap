"""Checks NEST's chance for each unrecorded species: of those given 70%, are about 70% on the cell's full list?

Usage: python species_test.py VISITS_DIR OUTPUT_CSV REGION [REGION ...]
"""

import sys
import zlib

import numpy as np
import pandas as pd

from cells import load_group, neighbour_table, surroundings, thin
from neighbours import nest
from thinning_test import GROUPS, VISIT_LEVELS, choose_cells

BANDS = [0, 0.05, 0.2, 0.4, 0.6, 0.8, 0.95, 1]
TOP = 10


def score_cell(name: str, cells: dict, generator: np.random.Generator):
    """Yields one row per unrecorded species: its chance, and whether the full list has it."""
    names, weights = surroundings(name, cells)
    around = [cells[other] for other in names]
    for visits in VISIT_LEVELS:
        focal = thin(cells[name], visits, 'recorders', generator)
        table, _ = neighbour_table(focal, around)
        result = nest(table, weights)
        if result is None:
            continue
        species = np.unique(np.concatenate([focal.species, *(cell.species for cell in around)]))
        unseen = table[:, 0] == 0
        chances = result.probabilities[unseen]
        present = np.isin(species[unseen], cells[name].species)
        ranks = np.argsort(np.argsort(-chances))
        yield pd.DataFrame({'cell': name, 'visits': visits, 'chance': chances, 'present': present, 'top': ranks < TOP})


def main(folder: str, output: str, regions: list[str]) -> None:
    """Prints how often species in each band of chance were really there."""
    rows = []
    for region in regions:
        for group in GROUPS:
            generator = np.random.default_rng(zlib.crc32(f'{region}/{group}'.encode()))
            cells = load_group(f'{folder}/{region}.parquet', group)
            for name in choose_cells(cells, generator):
                rows += [part.assign(region=region, group=group) for part in score_cell(name, cells, generator)]
    table = pd.concat(rows)
    bands = pd.cut(table['chance'], BANDS, include_lowest=True)
    summary = table.groupby([bands, 'group'], observed=True)['present'].mean().unstack()
    summary['all'] = table.groupby(bands, observed=True)['present'].mean()
    summary['mean chance'] = table.groupby(bands, observed=True)['chance'].mean()
    summary['species'] = table.groupby(bands, observed=True).size()
    summary.to_csv(output)
    print(summary.round(2).to_string())
    print('Top ten really there:', table[table['top']].groupby('group')['present'].mean().round(2).to_dict())


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3:])
