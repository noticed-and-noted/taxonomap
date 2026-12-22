"""Scores every method against organised atlases, using only GBIF records from outside the atlas.

Usage: python atlas_test.py RECORDS_DIR OUTPUT_CSV
"""

from __future__ import annotations

import sys
from dataclasses import dataclass

import duckdb
import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

from cells import CellRecords
from neighbours import NestSettings
from scoring import estimate_all, method_names, summarise

KM_PER_DEGREE = 111.2
MAXIMUM_CELLS = 150


@dataclass(frozen=True)
class Atlas:
    """An atlas dataset, the records that count as its truth and the GBIF records comparable to it."""

    region: str
    key: str
    group: str
    kind: str  # SQL that picks the group
    size_km: float  # width of the squares compared
    comparable: str  # SQL limiting the non-atlas records to the atlas's years and season
    truth: str = 'true'
    minimum_atlas_visits: int = 1
    regrid: bool = False  # group a fine atlas into larger squares


BIRDS, PLANTS = "class = 'Aves'", "phylum = 'Tracheophyta'"
ATLASES = {
    'SABAP2, Western Cape': Atlas(
        'w_cape', '906e6978-e292-4a8b-9c39-adf6bb0f3323', 'birds', BIRDS, 8.4, 'year >= 2007', minimum_atlas_visits=20
    ),
    'Ontario 2001-05': Atlas(
        's_ontario', '82d54d68-f762-11e1-a439-00145eb45e9a', 'birds', BIRDS, 10, 'year between 1996 and 2010 and month in (5, 6, 7)'
    ),
    'Flanders 2000-02': Atlas(
        'flanders', '81c5a091-6e94-40db-a2a4-48f4de42d410', 'birds', BIRDS, 10,
        'year between 1996 and 2010 and month in (4, 5, 6, 7)', regrid=True,
    ),
    'Florabank1': Atlas(
        'flanders', '271c444f-f8d8-4986-b748-e7367755c0c1', 'plants', PLANTS, 10, 'year >= 1990', 'year >= 1990', regrid=True
    ),
}


def to_plane(latitude: np.ndarray, longitude: np.ndarray, middle: float) -> np.ndarray:
    """Kilometres east and north, accurate enough within one region."""
    return np.stack([longitude * KM_PER_DEGREE * np.cos(np.radians(middle)), latitude * KM_PER_DEGREE], axis=1)


def read_atlas(connection, records: str, atlas: Atlas) -> tuple[pd.DataFrame, np.ndarray, float]:
    """The atlas's species by square, the squares' centres in kilometres and the latitude they are based on."""
    rows = connection.execute(f"""
        select distinct specieskey, round(lat, 3) lat, round(lon, 3) lon, hash(d, rec) visit
        from read_parquet('{records}/b*.parquet')
        where region = '{atlas.region}' and datasetkey = '{atlas.key}' and {atlas.kind} and {atlas.truth}""").df()
    middle = float(rows['lat'].mean())
    plane = to_plane(rows['lat'].to_numpy(), rows['lon'].to_numpy(), middle)
    if atlas.regrid:
        plane = (np.floor(plane / atlas.size_km) + 0.5) * atlas.size_km
    centres, rows['square'] = np.unique(plane.round(2), axis=0, return_inverse=True)
    return rows, centres, middle


def read_others(connection, records: str, atlas: Atlas, centres: np.ndarray, middle: float) -> pd.DataFrame:
    """Comparable non-atlas records of species the atlas knows, placed in the atlas's squares."""
    rows = connection.execute(f"""
        with atlas_species as (select distinct specieskey from read_parquet('{records}/b*.parquet')
            where region = '{atlas.region}' and datasetkey = '{atlas.key}' and {atlas.truth})
        select specieskey, round(lat, 3) lat, round(lon, 3) lon,
            hash(d, case when norec then hash(datasetkey) else rec end) visit, count(*) records
        from read_parquet('{records}/b*.parquet') semi join atlas_species using (specieskey)
        where region = '{atlas.region}' and datasetkey != '{atlas.key}' and {atlas.kind} and {atlas.comparable}
            and d is not null and day is not null and coalesce(unc, 0) <= {atlas.size_km * 1000}
        group by all""").df()
    plane = to_plane(rows['lat'].to_numpy(), rows['lon'].to_numpy(), middle)
    _, rows['square'] = cKDTree(centres).query(plane)
    inside = (np.abs(plane - centres[rows['square']]) <= atlas.size_km / 2 + 0.3).all(axis=1)
    return rows[inside].groupby(['square', 'specieskey', 'visit'], as_index=False)['records'].sum()


def ring_weights(centres: np.ndarray, square: int, size: float) -> tuple[np.ndarray, np.ndarray]:
    """Squares within about two widths, touching ones counting more."""
    distance = np.hypot(*(centres - centres[square]).T)
    near = np.nonzero((distance > 0) & (distance < 2.3 * size))[0]
    return near, np.where(distance[near] < 1.6 * size, 1.0, 0.6)


def score_atlas(name: str, atlas: Atlas, connection, records: str, generator) -> list[dict]:
    """Every method's estimate for each well-surveyed square of one atlas."""
    truth_rows, centres, middle = read_atlas(connection, records, atlas)
    others = read_others(connection, records, atlas, centres, middle)
    cells = {
        int(square): CellRecords(*(part[column].to_numpy() for column in ('specieskey', 'visit', 'records', 'visit')))
        for square, part in others.groupby('square')
    }
    known = truth_rows.groupby('square').agg(visits=('visit', 'nunique'), species=('specieskey', 'nunique'))
    usable = known[(known['visits'] >= atlas.minimum_atlas_visits) & (known['species'] >= 40)].index
    listed = truth_rows.groupby('square')['specieskey'].unique()
    rows = []
    for square in generator.permutation(usable.to_numpy()):
        near, distance_weights = ring_weights(centres, square, atlas.size_km)
        recorded = np.array([other in cells for other in near], dtype=bool)
        if square not in cells or len(np.unique(cells[square].species)) < 6 or recorded.sum() < 4:
            continue
        weights = np.append(1.0, distance_weights[recorded])
        around = [cells[other] for other in near[recorded]]
        truth = len(np.union1d(listed[square], cells[square].species))
        row = {'region': name, 'group': atlas.group, 'cell': square, 'truth': truth}
        row['own_visits'] = len(np.unique(cells[square].visits))
        rows.append(row | estimate_all(cells[square], around, weights, NestSettings()))
        if len(rows) == MAXIMUM_CELLS:
            break
    print(name, len(usable), 'well-surveyed squares,', len(rows), 'tested', flush=True)
    return rows


def main(records: str, output: str) -> None:
    """Runs every atlas."""
    connection = duckdb.connect()
    connection.execute("set threads=4; set memory_limit='7GB'; set enable_progress_bar=false")
    generator = np.random.default_rng(11)
    rows = [row for name, atlas in ATLASES.items() for row in score_atlas(name, atlas, connection, records, generator)]
    table = pd.DataFrame(rows)
    table.to_csv(output, index=False)
    print(summarise(table, method_names(table)).round(3))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
