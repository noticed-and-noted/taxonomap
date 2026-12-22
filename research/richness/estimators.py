"""Species richness and coverage estimators for one map cell.

Published formulas were checked against the original papers or the authors' own code; each docblock names the source.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.special import gammaln

RARE_CUTOFF = 10
CURVE_POINTS = 25
FRESCALO_PHI = 0.74


@dataclass
class Sample:
    """One cell's records, reduced to what the estimators need."""

    incidences: np.ndarray  # visits holding each observed species
    abundances: np.ndarray  # records of each observed species
    unit_sizes: np.ndarray  # species seen in each visit
    unit_uniques: np.ndarray  # species seen in that visit and no other

    @property
    def units(self) -> int:
        """Number of sampling units."""
        return len(self.unit_sizes)

    @property
    def observed(self) -> int:
        """Number of species recorded."""
        return len(self.incidences)

    def frequency(self, times: int) -> int:
        """Species found in exactly `times` units."""
        return int(np.count_nonzero(self.incidences == times))


def make_sample(species: np.ndarray, units: np.ndarray, records: np.ndarray | None = None) -> Sample:
    """Builds a sample from unique species-unit pairs, with the records behind each pair."""
    _, species_index, incidences = np.unique(species, return_inverse=True, return_counts=True)
    _, unit_index, unit_sizes = np.unique(units, return_inverse=True, return_counts=True)
    records = np.ones(len(species)) if records is None else records
    abundances = np.bincount(species_index, weights=records)
    is_unique = incidences[species_index] == 1
    uniques = np.bincount(unit_index[is_unique], minlength=len(unit_sizes))
    return Sample(incidences, abundances, unit_sizes, uniques)


def _count(counts: np.ndarray, times: int) -> int:
    return int(np.count_nonzero(counts == times))


def _chao_unseen(once: float, twice: float, size: float) -> float:
    """Chao's lower bound on unseen species, in the form used when `twice` may be zero (Chao 1987)."""
    shrink = (size - 1) / size
    if twice > 0:
        return shrink * once**2 / (2 * twice)
    return shrink * once * (once - 1) / 2


def _improved_unseen(counts: np.ndarray, size: float) -> float:
    """Extra unseen species from those found three and four times (Chiu et al. 2014, eq. 13)."""
    if size <= 3:
        return 0.0
    once, twice, thrice = (_count(counts, times) for times in (1, 2, 3))
    four = max(_count(counts, 4), 1)
    inner = once - (size - 3) / (size - 1) * twice * thrice / (2 * four)
    return (size - 3) / (4 * size) * thrice / four * max(inner, 0)


def chao(counts: np.ndarray, size: float) -> float:
    """Chao1 when given record counts, Chao2 when given incidence counts."""
    return len(counts) + _chao_unseen(_count(counts, 1), _count(counts, 2), size)


def chao_corrected(counts: np.ndarray, size: float) -> float:
    """The bias-corrected Chao estimate, as Taxonomap uses today."""
    once, twice = _count(counts, 1), _count(counts, 2)
    return len(counts) + (size - 1) / size * once * (once - 1) / (2 * (twice + 1))


def improved_chao(counts: np.ndarray, size: float) -> float:
    """iChao1 or iChao2 (Chiu et al. 2014)."""
    return chao(counts, size) + _improved_unseen(counts, size)


def coverage_estimator(counts: np.ndarray, size: float) -> float:
    """ACE for record counts, ICE for incidence counts (Lee & Chao 1994; SpadeR's Model(h))."""
    rare = counts[counts <= RARE_CUTOFF]
    total, once, twice = rare.sum(), _count(rare, 1), _count(rare, 2)
    if len(rare) == 0 or total <= 1:
        return float(len(counts))
    if once == 0:
        coverage = 1.0
    else:
        kept = 2 * twice / ((size - 1) * once + 2 * twice) if twice else 2 / ((size - 1) * (once - 1) + 2)
        coverage = 1 - once / total * (1 - kept)
    if coverage <= 0:
        return chao(counts, size)
    pairs = (rare * (rare - 1.0)).sum()
    variation = max(len(rare) / coverage * size / (size - 1) * pairs / total / (total - 1) - 1, 0)
    return len(counts) - len(rare) + len(rare) / coverage + once / coverage * variation


def jackknife_first(counts: np.ndarray, size: float) -> float:
    """First-order jackknife (Smith & van Belle 1984)."""
    return len(counts) + _count(counts, 1) * (size - 1) / size


def jackknife_second(counts: np.ndarray, size: float) -> float:
    """Second-order jackknife (Smith & van Belle 1984)."""
    if size < 3:
        return jackknife_first(counts, size)
    once, twice = _count(counts, 1), _count(counts, 2)
    return len(counts) + once * (2 * size - 3) / size - twice * (size - 2) ** 2 / (size * (size - 1))


def jackknife_corrected(counts: np.ndarray, size: float) -> float:
    """First-order jackknife times 1 + P², P the share of uniques (Lopez et al. 2012, as coded in BAT)."""
    share = _count(counts, 1) / len(counts)
    return jackknife_first(counts, size) * (1 + share**2)


def bootstrap(counts: np.ndarray, size: float) -> float:
    """Closed-form bootstrap estimate (Smith & van Belle 1984)."""
    return len(counts) + float(((1 - counts / size) ** size).sum())


def chao_uneven(sample: Sample) -> float:
    """Chao's bound when units differ in effort: unique pairs across different units replace Q1² / 2."""
    uniques = sample.unit_uniques.astype(float)
    pairs = (uniques.sum() ** 2 - (uniques**2).sum()) / 2
    return sample.observed + pairs / (sample.frequency(2) + 1)


def chao_lee_jeng(sample: Sample) -> float:
    """Coverage estimator for effort and species both varying (Chao, Lee & Jeng 1992, eq. 3.22)."""
    counts, sizes = sample.incidences.astype(float), sample.unit_sizes.astype(float)
    once = sample.frequency(1)
    coverage = 1 - once / counts.sum()
    unit_pairs = sizes.sum() ** 2 - (sizes**2).sum()
    if coverage <= 0 or unit_pairs <= 0:
        return chao(sample.incidences, sample.units)
    base = sample.observed / coverage
    variation = max(base * (counts * (counts - 1)).sum() / unit_pairs - 1, 0)
    return base + once / coverage * variation


def omega(sample: Sample) -> float:
    """The spatial Omega estimator (Tekwa et al. 2023, eq. 2.5, as in their R package)."""
    occupancy = sample.incidences / sample.units
    density = sample.abundances / sample.units
    seen = 1 - (1 - (1 - np.exp(-density / occupancy)) * occupancy) ** sample.units
    return sample.observed / seen.mean()


def rarefy(sample: Sample, sizes: np.ndarray) -> np.ndarray:
    """Expected species in random subsets of units (Colwell et al. 2012)."""
    counts, weights = np.unique(sample.incidences, return_counts=True)
    left = sample.units - counts[:, None]
    possible = left >= sizes[None, :]
    log_missed = (
        gammaln(left + 1)
        + gammaln(sample.units - sizes + 1)
        - gammaln(np.where(possible, left - sizes, 0) + 1)
        - gammaln(sample.units + 1)
    )
    missed = np.where(possible, np.exp(log_missed), 0)
    return sample.observed - (weights[:, None] * missed).sum(axis=0)


def clench(sample: Sample) -> float:
    """Level at which a Clench curve fitted to the accumulation curve flattens (KnowBR's approach)."""
    sizes = np.unique(np.linspace(1, sample.units, CURVE_POINTS).round())
    species = rarefy(sample, sizes)
    rates = np.geomspace(1e-5, 10, 160)[:, None]
    shape = sizes / (1 + rates * sizes)
    slope = (shape * species).sum(axis=1) / (shape**2).sum(axis=1)
    misfit = ((slope[:, None] * shape - species) ** 2).sum(axis=1)
    best = int(misfit.argmin())
    return max(float(slope[best] / rates[best, 0]), sample.observed)


def extrapolate_double(sample: Sample) -> float:
    """Species expected after doubling the effort, the furthest iNEXT advises going (Chao et al. 2014)."""
    size, once = sample.units, sample.frequency(1)
    unseen = _chao_unseen(once, sample.frequency(2), size)
    if unseen <= 0:
        return float(sample.observed)
    return sample.observed + unseen * (1 - (1 - once / (size * unseen + once)) ** size)


def incidence_coverage(sample: Sample) -> float:
    """Share of all incidences that belong to recorded species (Chao & Jost 2012; iNEXT)."""
    size, total = sample.units, sample.incidences.sum()
    once, twice = sample.frequency(1), sample.frequency(2)
    if once == 0:
        return 1.0
    if twice > 0:
        share = (size - 1) * once / ((size - 1) * once + 2 * twice)
    else:
        share = (size - 1) * (once - 1) / ((size - 1) * (once - 1) + 2)
    return 1 - once / total * share


def own_record_estimates(sample: Sample) -> dict[str, float]:
    """Every estimate that needs only the cell's own records."""
    incidences, units = sample.incidences, sample.units
    records, total = sample.abundances, sample.abundances.sum()
    return {
        'observed': float(sample.observed),
        'chao1': chao_corrected(records, total),
        'ichao1': improved_chao(records, total),
        'ace': coverage_estimator(records, total),
        'jack1_records': jackknife_first(records, total),
        'chao2': chao(incidences, units),
        'chao2_bc': chao_corrected(incidences, units),
        'ichao2': improved_chao(incidences, units),
        'ice': coverage_estimator(incidences, units),
        'jack1': jackknife_first(incidences, units),
        'jack2': jackknife_second(incidences, units),
        'jack1_p': jackknife_corrected(incidences, units),
        'bootstrap': bootstrap(incidences, units),
        'chao_uneven': chao_uneven(sample),
        'chao_lee_jeng': chao_lee_jeng(sample),
        'omega': omega(sample),
        'clench': clench(sample),
        'double_effort': extrapolate_double(sample),
    }
