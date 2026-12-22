"""Runs every estimator on one thinned cell and scores the results against the truth."""

from __future__ import annotations

import time

import numpy as np
import pandas as pd

import estimators
import neighbours
from cells import CellRecords, neighbour_table

KEYS = ['region', 'group', 'cell', 'visits', 'mode', 'around']


def estimate_all(
    focal: CellRecords, around: list[CellRecords], weights: np.ndarray, settings: neighbours.NestSettings
) -> dict[str, float]:
    """Every estimate for one cell. NEST falls back to the uneven-effort Chao bound when it declines."""
    sample = focal.sample()
    results = estimators.own_record_estimates(sample)
    results['coverage'] = estimators.incidence_coverage(sample)
    if not around:
        return results
    table, efforts = neighbour_table(focal, around)
    results['neighbour_level'] = neighbours.neighbour_level(table)
    results['frescalo'] = neighbours.frescalo(table, weights)
    results['occupancy'] = neighbours.occupancy(table, efforts)
    started = time.perf_counter()
    nest = neighbours.nest(table, weights, settings)
    results['nest_ms'] = (time.perf_counter() - started) * 1000
    results['nest_gave_estimate'] = float(nest is not None)
    if nest is None:
        results['nest'] = results['chao_uneven']
    else:
        results.update(nest=nest.richness, nest_low=nest.low, nest_high=nest.high)
    return results


def summarise(rows: pd.DataFrame, methods: list[str]) -> pd.DataFrame:
    """Bias, typical error and RMSLE of each method over the rows given."""
    ratios = np.log(rows[methods].astype(float).div(rows['truth'], axis=0))
    return pd.DataFrame(
        {
            'bias': np.exp(ratios.median()) - 1,
            'typical_error': np.exp(ratios.abs().median()) - 1,
            'rmsle': np.sqrt((ratios**2).mean()),
        }
    ).sort_values('rmsle')


def method_names(rows: pd.DataFrame) -> list[str]:
    """The columns that hold estimates."""
    skip = {*KEYS, 'truth', 'truth_repeat', 'coverage', 'true_coverage', 'nest_ms', 'nest_low', 'nest_high',
            'nest_gave_estimate', 'own_visits', 'scenario', 'unit', 'unit_count'}
    return [column for column in rows.columns if column not in skip]
