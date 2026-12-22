"""Loads species-by-visit tables and assembles a cell with its neighbours."""

from __future__ import annotations

from dataclasses import dataclass

import duckdb
import h3
import numpy as np

from estimators import Sample, incidence_coverage, make_sample

NEIGHBOUR_RINGS = 2
RING_WEIGHTS = {0: 1.0, 1: 1.0, 2: 0.6}


@dataclass
class CellRecords:
    """One cell's unique species-visit pairs."""

    species: np.ndarray
    visits: np.ndarray
    records: np.ndarray
    recorders: np.ndarray

    def sample(self) -> Sample:
        """The cell as input to the estimators."""
        return make_sample(self.species, self.visits, self.records)

    def keep(self, wanted: np.ndarray) -> CellRecords:
        """The cell with only the chosen visits."""
        mask = np.isin(self.visits, wanted)
        return CellRecords(self.species[mask], self.visits[mask], self.records[mask], self.recorders[mask])


def load_group(path: str, group: str, extra: str = 'true') -> dict[str, CellRecords]:
    """Reads one group's visits from a prepared region, keyed by H3 cell."""
    rows = duckdb.connect().execute(f"""
        select cell, dense_rank() over (order by species_key) species,
            dense_rank() over (order by d, recorder) visit, recorder, sum(records) records
        from '{path}' where grp = '{group}' and {extra}
        group by cell, species_key, d, recorder order by cell""").fetchnumpy()
    cells, starts = np.unique(rows['cell'], return_index=True)
    ends = np.append(starts[1:], len(rows['cell']))
    return {
        h3.int_to_str(int(cell)): CellRecords(
            *(rows[name][start:end] for name in ('species', 'visit', 'records', 'recorder'))
        )
        for cell, start, end in zip(cells, starts, ends)
    }


def thin(cell: CellRecords, visits: int, mode: str, generator: np.random.Generator) -> CellRecords:
    """Keeps some visits, chosen one by one ('visits') or a whole recorder at a time ('recorders')."""
    distinct, first = np.unique(cell.visits, return_index=True)
    order = generator.permutation(len(distinct))
    if mode == 'recorders':
        recorders = cell.recorders[first]
        people = generator.permutation(np.unique(recorders))
        rank = {person: position for position, person in enumerate(people)}
        order = np.lexsort((generator.random(len(distinct)), [rank[person] for person in recorders]))
    return cell.keep(distinct[order[:visits]])


def neighbour_table(focal: CellRecords, around: list[CellRecords]) -> tuple[np.ndarray, np.ndarray]:
    """Visits per species in the cell (first column) and its neighbours, and each one's number of visits."""
    everyone = [focal, *around]
    species = np.unique(np.concatenate([cell.species for cell in everyone]))
    table = np.zeros((len(species), len(everyone)))
    for column, cell in enumerate(everyone):
        table[:, column] = np.bincount(np.searchsorted(species, cell.species), minlength=len(species))
    return table, np.array([len(np.unique(cell.visits)) for cell in everyone], dtype=float)


def surroundings(name: str, cells: dict[str, CellRecords]) -> tuple[list[str], np.ndarray]:
    """Names and distance weights of a cell's recorded neighbours; the first weight is the cell's own."""
    names, weights = [], [RING_WEIGHTS[0]]
    for ring in range(1, NEIGHBOUR_RINGS + 1):
        for other in h3.grid_ring(name, ring):
            if other in cells:
                names.append(other)
                weights.append(RING_WEIGHTS[ring])
    return names, np.array(weights)


def is_well_recorded(cell: CellRecords, visits: int = 300, species: int = 40, coverage: float = 0.95) -> bool:
    """True when a cell's full list is good enough to stand in for the truth."""
    if len(cell.species) < visits or len(np.unique(cell.visits)) < visits:
        return False
    sample = cell.sample()
    return sample.observed >= species and incidence_coverage(sample) >= coverage
