"""Lists the places that bad coordinates often fall on: country centres, capitals, institutions and GBIF's office.

Usage: python reference_points.py OUTPUT_DIR. The places and distances are those of the R package CoordinateCleaner, which
is GPL-3, so its data is downloaded rather than copied here. Needs the `rdata` package.
"""

import io
import re
import sys
import tarfile
import urllib.request
import warnings

import h3
import pandas as pd
import rdata

PACKAGE = 'https://cran.r-project.org/src/contrib/CoordinateCleaner_3.0.1.tar.gz'
CENTRE, CAPITAL, INSTITUTION, OFFICE = 8, 16, 32, 64
METRES = {CENTRE: 1_000, CAPITAL: 10_000, INSTITUTION: 100, OFFICE: 1_000}
# How many rings of size-6 hexes are sure to cover each distance.
RINGS = {CENTRE: 1, CAPITAL: 3, INSTITUTION: 1, OFFICE: 1}
OFFICE_PLACE = (55.67, 12.58)


def read_table(package: tarfile.TarFile, name: str) -> pd.DataFrame:
    """One of the package's data tables."""
    with warnings.catch_warnings():
        warnings.simplefilter('ignore')
        content = io.BytesIO(package.extractfile(f'CoordinateCleaner/data/{name}.rda').read())
        return rdata.read_rda(content)[name]


def places(table: pd.DataFrame, latitude: str, longitude: str, rule: int) -> pd.DataFrame:
    """The distinct places in two columns, tagged with the rule they belong to."""
    found = table[[latitude, longitude]].astype(float).dropna().drop_duplicates()
    return found.set_axis(['latitude', 'longitude'], axis=1).assign(rule=rule)


def main(output: str) -> None:
    """Writes one row for each place and each size-6 hex that its distance could reach."""
    with urllib.request.urlopen(PACKAGE) as response:
        package = tarfile.open(fileobj=io.BytesIO(response.read()))
    countries, institutions = read_table(package, 'countryref'), read_table(package, 'institutions')
    points = pd.concat([
        places(countries, 'centroid.lat', 'centroid.lon', CENTRE),
        places(countries, 'capital.lat', 'capital.lon', CAPITAL),
        places(institutions, 'decimalLatitude', 'decimalLongitude', INSTITUTION),
        pd.DataFrame([(*OFFICE_PLACE, OFFICE)], columns=['latitude', 'longitude', 'rule']),
    ])
    points = points[points['latitude'].between(-90, 90) & points['longitude'].between(-180, 180)]
    points['metres'] = points['rule'].map(METRES)
    points['cell'] = [[h3.str_to_int(near) for near in h3.grid_disk(h3.latlng_to_cell(row.latitude, row.longitude, 6), RINGS[row.rule])]
                      for row in points.itertuples()]
    points.explode('cell').astype({'cell': 'uint64'}).to_parquet(f'{output}/places.parquet')
    print(points['rule'].value_counts().to_string())


if __name__ == '__main__':
    main(sys.argv[1])
