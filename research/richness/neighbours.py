"""Estimators that also use the records of surrounding cells, including the new one (NEST).

Tables are species by cell counts of visits. Column 0 is the cell being estimated.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from estimators import FRESCALO_PHI

OCCUPANCY_STEPS = 60
NEST_STEPS = 40


@dataclass(frozen=True)
class NestSettings:
    """NEST's constants, fixed on the development region only."""

    clumping: float = 1.5  # negative binomial size: smaller means a present species is more easily missed
    doubt: float = 3.0  # cells' worth of prior belief that a species is as likely absent as present
    richness_doubt: float = 1000.0  # species' worth of doubt about a cell being richer than its neighbours
    spread: float = 0.55  # log-scale spread of the unseen count, for the interval
    minimum_neighbours: int = 4  # recorded neighbours needed to give an estimate
    minimum_species: int = 6  # recorded species needed in the cell itself (Kusumoto et al. 2023)


@dataclass
class NestResult:
    """NEST's estimate for one cell; `probabilities` is each species' chance of being present."""

    richness: float
    low: float
    high: float
    probabilities: np.ndarray
    beyond_neighbours: float


def neighbour_level(visits: np.ndarray) -> float:
    """Taxonomap's current upper figure: the count only one neighbour in ten beats."""
    richness = (visits[:, 1:] > 0).sum(axis=0)
    return max(float(np.percentile(richness, 90)), float((visits[:, 0] > 0).sum()))


def frescalo(visits: np.ndarray, weights: np.ndarray) -> float:
    """Richness at Frescalo's standard effort (Hill 2012), with neighbours weighted by distance only."""
    frequency = (visits > 0) @ weights / weights.sum()
    frequency = np.minimum(frequency[frequency > 0], 1 - 1e-6)
    effort = 1.0
    rescaled = frequency
    for _ in range(100):
        rescaled = 1 - np.exp(effort * np.log(1 - frequency))
        effort *= FRESCALO_PHI / ((rescaled**2).sum() / rescaled.sum())
    return max(float(rescaled.sum()), float((visits[:, 0] > 0).sum()))


def occupancy(visits: np.ndarray, efforts: np.ndarray) -> float:
    """Richness from one occupancy-detection model per species, fitted by EM (MacKenzie et al. 2002)."""
    detected = visits > 0
    present = np.where(detected, 1.0, 0.5)
    occupied = present.mean(axis=1)
    for _ in range(OCCUPANCY_STEPS):
        chance = np.clip(visits.sum(axis=1) / (present @ efforts), 1e-9, 1 - 1e-9)
        missed = np.exp(np.log1p(-chance)[:, None] * efforts[None, :])
        silent = occupied[:, None] * missed
        present = np.where(detected, 1.0, silent / (silent + 1 - occupied[:, None] + 1e-12))
        occupied = np.clip(present.mean(axis=1), 1e-6, 1 - 1e-9)
    return float(present[:, 0].sum())


def _presence(visits: np.ndarray, weights: np.ndarray, settings: NestSettings) -> np.ndarray:
    """Each species' chance of being present in each cell, by EM.

    Three things are fitted in turn: how readily each species is recorded, how much effort each cell has had (from
    its records, not its number of visits), and how rich each cell is next to the others.
    """
    detected = visits > 0
    present = np.where(detected, 1.0, 0.5)
    effort = visits.sum(axis=0) / visits.sum()
    richer = np.ones(visits.shape[1])
    doubt = settings.doubt
    for _ in range(NEST_STEPS):
        common = (present @ weights + doubt / 2) / (weights.sum() + doubt)
        readiness = visits.sum(axis=1) / (present @ effort)
        effort = visits.sum(axis=0) / np.maximum(readiness @ present, 1e-12)
        missed = (1 + np.outer(readiness, effort) / settings.clumping) ** -settings.clumping
        prior_odds = np.outer(common / (1 - common), richer)
        odds = prior_odds * missed
        present = np.where(detected, 1.0, odds / (1 + odds))
        expected = (prior_odds / (1 + prior_odds)).sum(axis=0)
        richer *= (present.sum(axis=0) + settings.richness_doubt) / (expected + settings.richness_doubt)
        richer /= np.exp(np.log(richer).mean())
    return present


def _beyond_neighbours(visits: np.ndarray, present: np.ndarray) -> float:
    """Species nobody has recorded in any of the cells: Chao's bound for the area, times this cell's likely share."""
    totals = visits.sum(axis=1)
    rare = totals <= 2
    if not rare.any():
        return 0.0
    once, twice = np.count_nonzero(totals == 1), np.count_nonzero(totals == 2)
    unseen = min(once * (once - 1) / (2 * (twice + 1)), 2 * len(totals))
    return float(unseen * present[rare, 0].mean())


def nest(visits: np.ndarray, weights: np.ndarray, settings: NestSettings = NestSettings()) -> NestResult | None:
    """The new estimator: Neighbour-Effort Species Total.

    Adds up each neighbouring species' chance of being here unrecorded, then species no cell nearby has recorded.
    The answer is the geometric mean of that and Frescalo's, whose errors run the other way when neighbours are thin.

    @returns None when the cell or its neighbours hold too little to judge.
    """
    observed = int((visits[:, 0] > 0).sum())
    recorded_neighbours = np.count_nonzero(visits[:, 1:].sum(axis=0))
    if observed < settings.minimum_species or recorded_neighbours < settings.minimum_neighbours:
        return None
    recorded = visits.sum(axis=0) > 0
    present = _presence(visits[:, recorded], weights[recorded], settings)
    beyond = _beyond_neighbours(visits, present)
    richness = np.sqrt((float(present[:, 0].sum()) + beyond) * frescalo(visits, weights))
    unseen = max(float(richness) - observed, 0.0)
    factor = np.exp(1.645 * np.sqrt(settings.spread**2 + 1 / max(unseen, 1)))
    return NestResult(observed + unseen, observed + unseen / factor, observed + unseen * factor, present[:, 0], beyond)
