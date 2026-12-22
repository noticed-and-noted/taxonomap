"""Tests every method on made-up landscapes where the true richness is known.

Usage: python simulation_test.py OUTPUT_CSV [LANDSCAPES]
"""

from __future__ import annotations

import sys
from dataclasses import dataclass

import numpy as np
import pandas as pd

from cells import RING_WEIGHTS, CellRecords
from neighbours import NestSettings
from scoring import estimate_all, method_names, summarise

POOL = 400
RINGS = [0] + [1] * 6 + [2] * 12
VISIT_LEVELS = (10, 30, 100, 300)


@dataclass(frozen=True)
class Scenario:
    """What makes a landscape hard. The defaults are the friendliest case."""

    effort_spread: float = 0.3  # how much visits differ in thoroughness
    turnover: float = 0.0  # how much species' commonness changes from cell to cell
    focal_richness: float = 1.0  # the cell's richness next to its neighbours'
    neighbour_visits: float = 300.0
    copies: float = 0.0  # share of visits whose records are filed a second time under another name
    false_names: float = 0.0  # chance that a record is given the wrong species


SCENARIOS = {
    'even effort': Scenario(),
    'uneven effort': Scenario(effort_spread=1.2, turnover=0.7),
    'poorer than neighbours': Scenario(effort_spread=1.2, turnover=0.7, focal_richness=0.5),
    'richer than neighbours': Scenario(effort_spread=1.2, turnover=0.7, focal_richness=1.5),
    'neighbours thin too': Scenario(effort_spread=1.2, turnover=0.7, neighbour_visits=20),
    'duplicated records': Scenario(effort_spread=1.2, turnover=0.7, copies=0.3),
    'wrong names': Scenario(effort_spread=1.2, turnover=0.7, false_names=0.02),
}


def visit_cell(present: np.ndarray, rates: np.ndarray, visits: int, scenario: Scenario, generator) -> CellRecords:
    """Records made by a number of visits to one cell."""
    thoroughness = generator.lognormal(-scenario.effort_spread**2 / 2, scenario.effort_spread, visits)
    chance = 1 - np.exp(-np.outer(rates * present, thoroughness))
    species, visit = np.nonzero(generator.random(chance.shape) < chance)
    wrong = generator.random(len(species)) < scenario.false_names
    species = np.where(wrong, generator.integers(0, len(rates), len(species)), species)
    copied = np.isin(visit, np.nonzero(generator.random(visits) < scenario.copies)[0])
    species, visit = np.append(species, species[copied]), np.append(visit, visit[copied] + visits)
    pairs = np.unique(np.stack([species, visit]), axis=1)
    return CellRecords(pairs[0], pairs[1], np.ones(pairs.shape[1]), pairs[1])


def landscape(scenario: Scenario, visits: int, generator) -> tuple[CellRecords, list[CellRecords], int]:
    """A cell, its 18 neighbours and the cell's true number of species."""
    common = generator.lognormal(-3.5, 1.6, POOL)
    occupancy = generator.beta(0.8, 0.8, POOL)
    cells, truth = [], 0
    for position in range(len(RINGS)):
        richness = scenario.focal_richness if position == 0 else 1.0
        present = generator.random(POOL) < np.clip(occupancy * richness, 0, 1)
        rates = common * generator.lognormal(0, scenario.turnover, POOL)
        effort = visits if position == 0 else 2 + generator.poisson(scenario.neighbour_visits * generator.lognormal(0, 0.8))
        cells.append(visit_cell(present, rates, effort, scenario, generator))
        truth = int(present.sum()) if position == 0 else truth
    return cells[0], cells[1:], truth


def main(output: str, landscapes: int) -> None:
    """Runs every scenario and prints the scores."""
    generator, weights = np.random.default_rng(2026), np.array([RING_WEIGHTS[ring] for ring in RINGS])
    rows = []
    for name, scenario in SCENARIOS.items():
        for visits in VISIT_LEVELS:
            for _ in range(landscapes):
                focal, around, truth = landscape(scenario, visits, generator)
                if len(np.unique(focal.species)) < 6:
                    continue
                row = {'scenario': name, 'visits': visits, 'truth': truth}
                rows.append(row | estimate_all(focal, around, weights, NestSettings()))
    table = pd.DataFrame(rows)
    table.to_csv(output, index=False)
    scores = {name: summarise(part, method_names(table))['rmsle'] for name, part in table.groupby('scenario', sort=False)}
    print(pd.DataFrame(scores).round(2).sort_values('uneven effort'))


if __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 40)
