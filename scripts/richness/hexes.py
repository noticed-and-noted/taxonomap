"""Hex numbers: a cell's place among all of its resolution's, so a place divided by 7 is its parent's."""

import duckdb
import numpy as np

BASE_CELLS, CHILDREN = 122, 7
AROUND = 19
RING_STARTS = (0, 1, 7)
BASE_CELL_BIT, RESOLUTION_BITS = 45, 3
FINEST_RESOLUTION = 15


def hexes_at(resolution: int) -> int:
    """How many places a resolution has."""
    return BASE_CELLS * CHILDREN**resolution


def place_sql(cell: str, resolution: int) -> str:
    """SQL for the place of an H3 cell held as a number."""
    digits = [
        f'(({cell} >> {(FINEST_RESOLUTION - step) * RESOLUTION_BITS}) & 7) * {CHILDREN ** (resolution - step)}'
        for step in range(1, resolution + 1)
    ]
    base = f'(({cell} >> {BASE_CELL_BIT}) & 127) * {CHILDREN**resolution}'
    return f'({" + ".join([base, *digits])})::uinteger'


def neighbours(connection: duckdb.DuckDBPyConnection, places: np.ndarray, resolution: int) -> np.ndarray:
    """The 19 places around each place given, nearest first and -1 for none; other rows are all -1."""
    near = np.full((hexes_at(resolution), AROUND), -1, np.int32)
    connection.register('wanted', {'place': places})
    base = f'(place // {CHILDREN**resolution})'
    digits = ' | '.join(
        f'((place // {CHILDREN ** (resolution - step)} % 7) << {(FINEST_RESOLUTION - step) * RESOLUTION_BITS})'
        for step in range(1, resolution + 1)
    )
    unused = (1 << (FINEST_RESOLUTION - resolution) * RESOLUTION_BITS) - 1
    cell = f'((1::ubigint << 59) | ({resolution}::ubigint << 52) | ({base} << {BASE_CELL_BIT}) | {digits} | {unused})'
    rings = f'select place, h3_grid_disk_distances({cell}::ubigint, 2) as rings from (select place::ubigint place from wanted)'
    for ring, start in enumerate(RING_STARTS):
        found = connection.execute(
            f"""select place, slot, {place_sql('other', resolution)} as other from (
                select place, unnest(rings[{ring + 1}]) as other, generate_subscripts(rings[{ring + 1}], 1) as slot
                from ({rings}))"""
        ).fetchnumpy()
        near[found['place'].astype(np.int64), start + found['slot'].astype(np.int64) - 1] = found['other']
    connection.unregister('wanted')
    return near
