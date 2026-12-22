"""Times NEST on live GBIF counts: one GraphQL request for a hex and its 18 neighbours. Usage: python live_test.py"""

import sys
import time

import h3
import numpy as np
import requests

import neighbours
from cells import RING_WEIGHTS

ENDPOINT = 'https://graphql.gbif.org/graphql'
SPECIES_LIMIT = 5000
PLACES = {'Exeter': (50.8, -3.5), 'Nairobi': (-1.3, 36.8), 'Monteverde': (10.3, -84.8)}
GROUPS = {'birds': 212, 'moths': 797}

# GBIF also holds records of species looked for and not found. In one hex near Exeter they add 288 false bird species.
CLEAN_RECORDS = (
    '{type: not, predicate: {type: in, key: "basisOfRecord", values: ["LIVING_SPECIMEN", "FOSSIL_SPECIMEN"]}}, '
    '{type: equals, key: "occurrenceStatus", value: "PRESENT"}, '
    '{type: greaterThanOrEquals, key: "year", value: "1990"}, '
    '{type: or, predicates: [{type: isNull, key: "coordinateUncertaintyInMeters"}, '
    '{type: lessThanOrEquals, key: "coordinateUncertaintyInMeters", value: "10000"}]}'
)


def outline(cell: str) -> str:
    """A hex as anticlockwise WKT."""
    corners = [(longitude, latitude) for latitude, longitude in h3.cell_to_boundary(cell)]
    return 'POLYGON((' + ','.join(f'{x:.5f} {y:.5f}' for x, y in [*corners, corners[0]]) + '))'


def fetch(cells: list[str], taxon: int) -> tuple[list[dict[str, int]], float, int]:
    """Species record counts for each cell, with the seconds and bytes the request took."""
    parts = []
    for number, cell in enumerate(cells):
        predicate = (
            f'{{type: and, predicates: [{{type: within, geometry: "{outline(cell)}"}}, '
            f'{{type: equals, key: "taxonKey", value: "{taxon}"}}, {CLEAN_RECORDS}]}}'
        )
        parts.append(f'c{number}: occurrenceSearch(predicate: {predicate}) '
                     f'{{ facet {{ speciesKey(size: {SPECIES_LIMIT}) {{ key count }} }} }}')
    started = time.perf_counter()
    response = requests.post(ENDPOINT, json={'query': '{' + ' '.join(parts) + '}'}, timeout=90)
    seconds = time.perf_counter() - started
    body = response.json()
    if 'data' not in body or body.get('errors'):
        sys.exit(str(body)[:400])
    results = [body['data'][f'c{number}']['facet']['speciesKey'] or [] for number in range(len(cells))]
    return [{entry['key']: entry['count'] for entry in result} for result in results], seconds, len(response.content)


def main() -> None:
    """Prints NEST's live answer and its cost for each place and group."""
    for place, (latitude, longitude) in PLACES.items():
        for group, taxon in GROUPS.items():
            home = h3.latlng_to_cell(latitude, longitude, 5)
            cells = [home, *h3.grid_ring(home, 1), *h3.grid_ring(home, 2)]
            counts, seconds, size = fetch(cells, taxon)
            species = sorted(set().union(*counts))
            table = np.array([[count.get(key, 0) for count in counts] for key in species], dtype=float)
            weights = np.array([RING_WEIGHTS[h3.grid_distance(home, cell)] for cell in cells])
            started = time.perf_counter()
            result = neighbours.nest(table, weights)
            spent = (time.perf_counter() - started) * 1000
            answer = f'{result.richness:.0f} ({result.low:.0f}-{result.high:.0f})' if result else 'no estimate'
            print(f'{place} {group}: {len(counts[0])} recorded, {answer}; {seconds:.1f} s, {size / 1000:.0f} kB, {spent:.0f} ms')


if __name__ == '__main__':
    main()
