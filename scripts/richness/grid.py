"""Explore's hexagons, which are GBIF's map tiles', as numbers. `src/lib/richness/hexGrid.ts` numbers them the same way.

At a level, `columns_at` columns of flat-topped hexagons go round a Web Mercator world. Odd columns sit half a hexagon
lower than even ones, and row 0's hexagons are cut in half by the top of the world, about 85° north. A hexagon's place
counts through its tile, row by row, after all the places of the tiles before it.
"""

import math

import numpy as np

COLUMNS_ACROSS = 29
# Hexagons are this much shorter than they are far apart from one column to the next, so more rows fit than columns.
ROWS_PER_COLUMN = math.sqrt(3) / 2
# From this level up, files hold a tile rather than the world, so a zoomed-in map loads only its surroundings.
FIRST_TILED = 5
TILES_ACROSS = 16
TILE_LEVEL = 4
TILE_ROWS = 25
# Where Web Mercator's square world ends.
MOST_LATITUDE = 85.0511287
# A hexagon and the 18 around it, nearest first, as steps along two of the grid's three axes.
AROUND = [
    (across, down)
    for ring in range(3)
    for across in range(-2, 3)
    for down in range(-2, 3)
    if max(abs(across), abs(down), abs(across + down)) == ring
]


def columns_at(level: int) -> int:
    """How many columns go round the world."""
    return COLUMNS_ACROSS << level


def rows_at(level: int) -> int:
    """How many rows cover the world, the cut ones at its top and bottom included."""
    return math.floor(columns_at(level) * ROWS_PER_COLUMN) + 2


def tile_shape(level: int) -> tuple[int, int, int]:
    """How many columns and rows a tile has, and how many tiles go round the world."""
    if level < FIRST_TILED:
        return columns_at(level), rows_at(level), 1
    return columns_at(level) // TILES_ACROSS, TILE_ROWS << (level - TILE_LEVEL), TILES_ACROSS


def tile_size(level: int) -> int:
    """How many places a tile has."""
    columns, rows, _ = tile_shape(level)
    return columns * rows


def places_at(level: int) -> int:
    """How many places a level has."""
    _, rows, across = tile_shape(level)
    return tile_size(level) * across * math.ceil(rows_at(level) / rows)


# The nearest hexagon's centre is in the column either side of a point. `across` and `down` are in columns and rows.
MACROS = """
    create or replace macro row_in(down, col) as floor(down - (col % 2) / 2 + 0.5);
    create or replace macro miss(across, down, col) as
        2.25 * (across - col) * (across - col)
        + 3 * (row_in(down, col) + (col % 2) / 2 - down) * (row_in(down, col) + (col % 2) / 2 - down);
    create or replace macro column_of(across, down) as
        floor(across) + (miss(across, down, floor(across) + 1) < miss(across, down, floor(across)))::int;
    create or replace macro world_across(lng) as (lng + 180) / 360;
    create or replace macro world_down(lat) as (1 - asinh(tan(radians(lat))) / pi()) / 2;
"""


def place_sql(level: int, across: str = 'across', down: str = 'down') -> str:
    """SQL for the place of the hexagon that holds a point, as `world_across` and `world_down` give it."""
    columns, rows, tiles = tile_shape(level)
    column = f'column_of({across} * {columns_at(level)}, {down} * {columns_at(level) * ROWS_PER_COLUMN})'
    row = f'row_in({down} * {columns_at(level) * ROWS_PER_COLUMN}, {column})::integer'
    wrapped = f'({column}::integer % {columns_at(level)})'
    tile = f'({row} // {rows} * {tiles} + {wrapped} // {columns})'
    return f'({tile} * {columns * rows} + {row} % {rows} * {columns} + {wrapped} % {columns})::uinteger'


def neighbours(places: np.ndarray, level: int) -> np.ndarray:
    """The 19 places around each place given, nearest first and -1 for none; other rows are all -1."""
    columns, rows, tiles = tile_shape(level)
    tile, within = np.divmod(places.astype(np.int64), columns * rows)
    column = tile % tiles * columns + within % columns
    row = tile // tiles * rows + within // columns
    near = np.full((places_at(level), len(AROUND)), -1, np.int32)
    for slot, (across, down) in enumerate(AROUND):
        other = (column + across) % columns_at(level)
        # Odd columns sit half a row lower, which a step across changes.
        other_row = row + down + (across + column % 2 - (column + across) % 2) // 2
        inside = (other_row >= 0) & (other_row < rows_at(level))
        other_tile = other_row // rows * tiles + other // columns
        found = other_tile * columns * rows + other_row % rows * columns + other % columns
        near[places, slot] = np.where(inside, found, -1)
    return near
