"""Hill numbers and richness at a fixed coverage, for comparing cells rather than estimating totals."""

from __future__ import annotations

import numpy as np
from scipy.special import gammaln

from estimators import Sample, chao, incidence_coverage, rarefy

FURTHEST_EXTRAPOLATION = 2  # times the recorded effort, as iNEXT advises


def hill_number(sample: Sample, order: float) -> float:
    """Effective number of species of the given order, from visit frequencies (Chao et al. 2014)."""
    shares = sample.incidences / sample.incidences.sum()
    if order == 1:
        return float(np.exp(-(shares * np.log(shares)).sum()))
    return float((shares**order).sum() ** (1 / (1 - order)))


def _rarefied_coverage(sample: Sample, sizes: np.ndarray) -> np.ndarray:
    """Expected coverage of random subsets of the visits (Chao & Jost 2012)."""
    counts, weights = np.unique(sample.incidences, return_counts=True)
    left = sample.units - counts[:, None]
    possible = left >= sizes[None, :]
    log_missed = (
        gammaln(left + 1)
        + gammaln(sample.units - sizes)
        - gammaln(np.where(possible, left - sizes, 0) + 1)
        - gammaln(sample.units)
    )
    missed = np.where(possible, np.exp(log_missed), 0)
    return 1 - ((counts * weights)[:, None] * missed).sum(axis=0) / sample.incidences.sum()


def _extrapolated(sample: Sample, target: float) -> float | None:
    """Species expected once extra visits reach the target coverage, or None if that is too far away."""
    size, once, twice = sample.units, sample.frequency(1), sample.frequency(2)
    unseen = chao(sample.incidences, size) - sample.observed
    keep = (size - 1) * once / ((size - 1) * once + 2 * max(twice, 1))
    extra = np.log((1 - target) * sample.incidences.sum() / once) / np.log(keep) - 1
    if extra > (FURTHEST_EXTRAPOLATION - 1) * size or unseen <= 0:
        return None
    return sample.observed + unseen * (1 - (1 - once / (size * unseen + once)) ** max(extra, 0))


def richness_at_coverage(sample: Sample, target: float) -> float | None:
    """Species expected when `target` of all incidences belong to recorded species; None if out of reach."""
    if sample.units < 2:
        return None
    if incidence_coverage(sample) < target:
        return _extrapolated(sample, target)
    sizes = np.unique(np.geomspace(1, sample.units - 1, 60).round())
    coverage = _rarefied_coverage(sample, sizes)
    return float(np.interp(target, coverage, rarefy(sample, sizes)))
