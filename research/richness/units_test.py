"""Compares what to count as a sampling unit: visits, days, months, years, datasets, recorders or smaller hexes.

Usage: python units_test.py VISITS_DIR OUTPUT_CSV REGION [REGION ...]
"""

import sys
import zlib

import duckdb
import numpy as np
import pandas as pd

import estimators

UNITS = {
    'visit': ['d', 'recorder'],
    'day': ['d'],
    'month': ['year', 'month'],
    'year': ['year'],
    'dataset': ['datasetkey'],
    'recorder': ['recorder'],
    'smaller hex': ['subcell'],
}
GROUPS = ('birds', 'plants', 'moths')
CELLS_PER_GROUP = 25
VISIT_LEVELS = (30, 100, 300)
MINIMUM_VISITS = 1000
MINIMUM_SPECIES = 40
METHODS = ('chao2', 'jack1', 'jack1_p', 'jack2')


def pick_cells(connection, path: str, group: str) -> pd.DataFrame:
    """Every row of a random set of heavily visited cells."""
    return connection.execute(f"""
        with busy as (select cell from '{path}' where grp = '{group}' group by cell
            having count(distinct (d, recorder)) >= {MINIMUM_VISITS} and count(distinct species_key) >= {MINIMUM_SPECIES}
            order by hash(cell) limit {CELLS_PER_GROUP})
        select cell, species_key, datasetkey, d, year, month(d) as month, recorder, subcell
        from '{path}' semi join busy using (cell) where grp = '{group}'""").df()


def keep_visits(rows: pd.DataFrame, visits: int, generator: np.random.Generator) -> pd.DataFrame:
    """A thinner cell: whole recorders are added in random order until there are enough visits."""
    people = rows[['recorder', 'd']].drop_duplicates()
    order = {person: rank for rank, person in enumerate(generator.permutation(people['recorder'].unique()))}
    people = people.assign(rank=people['recorder'].map(order), tie=generator.random(len(people)))
    return rows.merge(people.sort_values(['rank', 'tie']).head(visits)[['recorder', 'd']], on=['recorder', 'd'])


def score_units(rows: pd.DataFrame, truth: int) -> list[dict]:
    """The incidence estimators' results under each choice of unit."""
    results = []
    for unit, columns in UNITS.items():
        codes = rows.groupby(columns).ngroup().to_numpy()
        pairs = np.unique(np.stack([pd.factorize(rows['species_key'])[0], codes]), axis=1)
        sample = estimators.make_sample(pairs[0], pairs[1])
        if sample.units < 3:
            continue
        counts, units = sample.incidences, sample.units
        results.append({
            'unit': unit, 'unit_count': units, 'truth': truth, 'observed': sample.observed,
            'chao2': estimators.chao(counts, units), 'jack1': estimators.jackknife_first(counts, units),
            'jack1_p': estimators.jackknife_corrected(counts, units),
            'jack2': estimators.jackknife_second(counts, units),
        })
    return results


def main(folder: str, output: str, regions: list[str]) -> None:
    """Tests every region and group."""
    connection, rows = duckdb.connect(), []
    connection.execute("set threads=4; set memory_limit='6GB'; set enable_progress_bar=false")
    for region in regions:
        for group in GROUPS:
            generator = np.random.default_rng(zlib.crc32(f'{region}/{group}/units'.encode()))
            for cell, full in pick_cells(connection, f'{folder}/{region}.parquet', group).groupby('cell'):
                truth = full['species_key'].nunique()
                for visits in VISIT_LEVELS:
                    kept = keep_visits(full, visits, generator)
                    labels = {'region': region, 'group': group, 'cell': cell, 'visits': visits}
                    rows += [labels | result for result in score_units(kept, truth)]
    table = pd.DataFrame(rows)
    table.to_csv(output, index=False)
    errors = np.log(table[list(METHODS)].div(table['truth'], axis=0)) ** 2
    print(np.sqrt(errors.groupby([table['group'], table['unit']]).mean()).round(3))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3:])
