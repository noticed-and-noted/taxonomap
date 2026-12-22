"""Checks the estimators against worked examples printed in the original papers. Run: python test_estimators.py"""

import numpy as np

import estimators


def counts_from(frequencies: list[int], observed: int) -> np.ndarray:
    """Incidence counts with the given numbers of species seen once, twice and so on; the rest are seen often."""
    counts = np.repeat(np.arange(1, len(frequencies) + 1), frequencies)
    return np.append(counts, np.full(observed - len(counts), 12))


def check(name: str, actual: float, published: float, tolerance: float = 0.006) -> None:
    """Fails when a figure differs from the published one by more than its rounding."""
    assert abs(actual - published) <= tolerance, f'{name}: {actual} against {published}'
    print(f'{name}: {actual:.2f}, published {published}')


def test_ciliates() -> None:
    """Chiu et al. 2014, table 4: soil ciliates from three areas of Namibia.

    The table prints 216.50 for Central Namibia's Chao2. That is a misprint: its own iChao2 (235.55) is that
    Chao2 plus 19.53, which gives 216.02, as does the paper's formula.
    """
    areas = {
        'Southern Namibia': ([85, 29, 14, 9], 154, 15, (233.33, 283.66, 270.26, 290.69)),
        'Central Namibia': ([69, 28, 13, 4], 136, 17, (200.94, 238.66, 216.02, 235.55)),
        'Etosha Pan': ([125, 44, 26, 14], 234, 19, (352.42, 427.08, 402.21, 436.88)),
    }
    methods = (estimators.jackknife_first, estimators.jackknife_second, estimators.chao, estimators.improved_chao)
    for area, (frequencies, observed, units, published) in areas.items():
        counts = counts_from(frequencies, observed)
        for method, expected in zip(methods, published):
            check(f'{area} {method.__name__}', method(counts, units), expected)


def test_rabbits() -> None:
    """Chao, Lee & Jeng 1992, section 4: 135 penned rabbits, 76 caught over 18 nights."""
    nightly = np.array([9, 8, 9, 14, 8, 5, 18, 11, 4, 3, 16, 5, 2, 7, 9, 0, 4, 10])
    counts = np.repeat([1, 2, 3, 4, 6, 7], [43, 16, 8, 6, 2, 1])
    sample = estimators.Sample(counts, counts, nightly, np.zeros(18))
    check('Rabbits chao_lee_jeng', estimators.chao_lee_jeng(sample), 139, 0.6)


def test_uneven_matches_even() -> None:
    """With equal effort the uneven-effort bound equals the bias-corrected Chao2, up to its finite-sample term."""
    generator = np.random.default_rng(7)
    detected = generator.random((400, 200)) < generator.lognormal(-5, 1, 400).clip(0, 0.9)[:, None]
    sample = estimators.make_sample(*np.nonzero(detected))
    ratio = estimators.chao_uneven(sample) / estimators.chao_corrected(sample.incidences, sample.units)
    check('Uneven against even', ratio, 1, 0.01)


if __name__ == '__main__':
    test_ciliates()
    test_rabbits()
    test_uneven_matches_even()
