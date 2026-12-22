"""Map views as ranges of H3 ids, so a database reads only the rows a view needs."""

import h3
import numpy as np

FINEST = 6
COVER_STEP = 2  # a view is covered with cells this many sizes coarser than the hexes it shows
EDGE_POINTS = 7
BITS_PER_SIZE = 3
SIZES = 15

BRITAIN = (-8, 49.8, 2, 59)
EUROPE = (-12, 35, 30, 62)
EXETER = (50.8, -3.5)
CITIES = [(51.5, -0.1), (48.8, 2.3), (52.5, 13.4), (40.4, -3.7), (41, -74),
          (-33.9, 18.4), (-1.3, 36.8), (35.7, 139.7), (-33.8, 151.2), (37.8, -122.4)]


def child_range(cell: str, size: int) -> tuple[int, int]:
    """The lowest and highest id of a cell's children at `size`; every child lies between them."""
    children = h3.cell_to_children(cell, size)
    return h3.str_to_int(children[0]), h3.str_to_int(children[-1])


def view_ranges(view: tuple, shown: int, stored: int) -> str:
    """SQL that keeps the rows of a (west, south, east, north) view.

    @param shown: the H3 size the map draws
    @param stored: the H3 size of the table's rows
    """
    west, south, east, north = view
    size = max(shown - COVER_STEP, 0)
    outline = h3.LatLngPoly([(south, west), (south, east), (north, east), (north, west)])
    cover = set(h3.polygon_to_cells(outline, size))
    for latitude in np.linspace(south, north, EDGE_POINTS):
        cover.update(h3.latlng_to_cell(latitude, longitude, size) for longitude in np.linspace(west, east, EDGE_POINTS))

    gap = 2 ** (BITS_PER_SIZE * (SIZES - stored) + BITS_PER_SIZE)
    joined: list[list[int]] = []
    for first, last in sorted(child_range(cell, stored) for cell in cover):
        if joined and first <= joined[-1][1] + gap:
            joined[-1][1] = max(last, joined[-1][1])
        else:
            joined.append([first, last])
    return '(' + ' or '.join(f'cell between {first} and {last}' for first, last in joined) + ')'


def neighbourhood(place: tuple[float, float], size: int = 5) -> str:
    """The ids of the cell at a (latitude, longitude) and its 18 neighbours, for an SQL `in`."""
    around = h3.grid_disk(h3.latlng_to_cell(*place, size), 2)
    return ','.join(str(h3.str_to_int(cell)) for cell in around)


def random_views(count: int, seed: int = 4) -> list[tuple]:
    """Views of 6 by 4 degrees near ten cities, as people might pan to."""
    random = np.random.default_rng(seed)
    views = []
    for _ in range(count):
        latitude, longitude = CITIES[random.integers(len(CITIES))]
        latitude, longitude = latitude + random.normal(0, 2), longitude + random.normal(0, 2)
        views.append((longitude - 3, latitude - 2, longitude + 3, latitude + 2))
    return views
