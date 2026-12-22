"""Thins well-recorded cells and asks every method to recover the full list.

Usage: python thinning_test.py VISITS_DIR OUTPUT_CSV REGION [REGION ...]
"""

import sys
import zlib

import numpy as np
import pandas as pd

from cells import CellRecords, is_well_recorded, load_group, surroundings, thin
from neighbours import NestSettings
from scoring import estimate_all

GROUPS = ('birds', 'plants', 'moths')
VISIT_LEVELS = (10, 30, 100)
CELLS_PER_GROUP = 40
MINIMUM_NEIGHBOURS = 4
THIN_REGION_FACTOR = 3
# Ontario's birds alone are 64 million rows, more than fits in memory.
ROW_FILTERS = {('s_ontario', 'birds'): 'year >= 2020'}


def thin_neighbours(around: list[CellRecords], visits: int, generator: np.random.Generator) -> list[CellRecords]:
    """Cuts every neighbour to a few times the cell's own effort, as in a region nobody records much."""
    return [thin(cell, visits * THIN_REGION_FACTOR, 'recorders', generator) for cell in around]


def choose_cells(cells: dict[str, CellRecords], generator: np.random.Generator) -> list[str]:
    """Well-recorded cells with enough recorded neighbours, in random order, up to the limit."""
    chosen = []
    for name in generator.permutation(sorted(cells)):
        if is_well_recorded(cells[name]) and len(surroundings(name, cells)[0]) >= MINIMUM_NEIGHBOURS:
            chosen.append(str(name))
        if len(chosen) == CELLS_PER_GROUP:
            break
    return chosen


def test_cell(name: str, cells: dict[str, CellRecords], generator: np.random.Generator, settings: NestSettings):
    """Yields one scored row for every thinning level, way of thinning and state of the neighbours."""
    full = cells[name]
    names, weights = surroundings(name, cells)
    around = [cells[other] for other in names]
    truth = len(np.unique(full.species))
    for visits in VISIT_LEVELS:
        sparse_around = thin_neighbours(around, visits, generator)
        for mode in ('visits', 'recorders'):
            focal = thin(full, visits, mode, generator)
            seen = np.isin(full.species, focal.species)
            for state, others in (('as recorded', around), ('thinned', sparse_around)):
                row = {'cell': name, 'visits': visits, 'mode': mode, 'around': state, 'truth': truth}
                yield row | {'true_coverage': seen.mean()} | estimate_all(focal, others, weights, settings)


def main(folder: str, output: str, regions: list[str]) -> None:
    """Tests every region and group and writes one row per trial."""
    rows = []
    for region in regions:
        for group in GROUPS:
            generator = np.random.default_rng(zlib.crc32(f'{region}/{group}'.encode()))
            cells = load_group(f'{folder}/{region}.parquet', group, ROW_FILTERS.get((region, group), 'true'))
            chosen = choose_cells(cells, generator)
            print(region, group, len(cells), 'cells,', len(chosen), 'tested', flush=True)
            for name in chosen:
                rows += [{'region': region, 'group': group} | row for row in test_cell(name, cells, generator, NestSettings())]
    pd.DataFrame(rows).to_csv(output, index=False)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3:])
