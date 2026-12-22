"""Scores the pass criteria in PROTOCOL.md. Usage: python criteria.py THINNING_CSV ATLAS_CSV"""

import sys

import numpy as np
import pandas as pd

from scoring import method_names

DEVELOPMENT_REGION = 'sw_britain'
MINIMUM_CELLS = 5
NEW_METHOD = 'nest'


def group_errors(rows: pd.DataFrame, methods: list[str]) -> pd.DataFrame:
    """RMSLE of each method for each region and group."""
    squares = np.log(rows[methods].div(rows['truth'], axis=0)) ** 2
    return np.sqrt(squares.groupby([rows['region'], rows['group']]).mean())


def drop_small_groups(rows: pd.DataFrame) -> pd.DataFrame:
    """Leaves out regions and groups with too few test cells."""
    return rows[rows.groupby(['region', 'group'])['cell'].transform('nunique') >= MINIMUM_CELLS]


def interval_share(rows: pd.DataFrame) -> float:
    """Share of cells whose 90% interval holds the truth, each region and group counting equally."""
    rows = rows.dropna(subset=['nest_low'])
    inside = (rows['truth'] >= rows['nest_low']) & (rows['truth'] <= rows['nest_high'])
    return inside.groupby([rows['region'], rows['group']]).mean().mean()


def compare(errors: pd.DataFrame, label: str) -> tuple[float, float]:
    """Prints the ranking and returns the new method's error and its best rival's."""
    means = errors.mean().sort_values()
    rivals = means.drop(NEW_METHOD)
    print(f'\n{label}\n{means.round(3).to_string()}')
    print(f'best rival {rivals.index[0]}: change {means[NEW_METHOD] / rivals.iloc[0] - 1:+.1%}')
    return means[NEW_METHOD], rivals.iloc[0]


def main(thinning: str, atlas: str) -> None:
    """Prints each criterion and whether it was met."""
    rows = drop_small_groups(pd.read_csv(thinning))
    rows = rows[rows['region'] != DEVELOPMENT_REGION]
    atlas_rows = pd.read_csv(atlas)
    methods = method_names(rows)
    print('Missing estimates:', rows[methods].isna().sum()[lambda count: count > 0].to_dict(),
          atlas_rows[methods].isna().sum()[lambda count: count > 0].to_dict())
    recorded, thinned = (rows[rows['around'] == state] for state in ('as recorded', 'thinned'))
    errors = group_errors(recorded, methods)
    new, rival = compare(errors, 'Neighbours as recorded')
    by_region = errors.groupby('region').mean()
    wins = int((by_region[NEW_METHOD] < by_region.drop(columns=NEW_METHOD).min(axis=1)).sum())
    print(by_region.T.round(3).sort_values('flanders').head(6).to_string())
    held = interval_share(recorded)
    new_thin, rival_thin = compare(group_errors(thinned, methods), 'Neighbours thinned')
    new_atlas, rival_atlas = compare(group_errors(atlas_rows, methods), 'Atlases')
    slowest = rows['nest_ms'].quantile(0.99)
    verdicts = {
        f'1. at least 10% better than the best rival ({new / rival - 1:+.1%})': new <= 0.9 * rival,
        f'2. wins in 4 of 5 regions ({wins})': wins >= 4,
        f'3. interval holds 80-97% ({held:.0%}; thin regions {interval_share(thinned):.0%}, '
        f'atlases {interval_share(atlas_rows):.0%})': 0.8 <= held <= 0.97,
        f'4. no more than 5% worse when neighbours are thin ({new_thin / rival_thin - 1:+.1%})': new_thin <= 1.05 * rival_thin,
        f'5. no worse on atlases ({new_atlas / rival_atlas - 1:+.1%})': new_atlas <= rival_atlas,
        f'6. under 50 ms (99th percentile {slowest:.0f} ms)': slowest < 50,
    }
    print('\n' + '\n'.join(f"{'PASS' if passed else 'FAIL'}  {name}" for name, passed in verdicts.items()))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
