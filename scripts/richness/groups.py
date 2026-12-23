"""The species groups that get a map: every kingdom, phylum, class, order, family and genus with species to compare."""

from dataclasses import dataclass

import duckdb
import numpy as np

RANKS = ('life', 'kingdom', 'phylum', 'class', 'order', 'family', 'genus')
COLUMNS = ('kingdom', 'phylum', 'class', '"order"', 'family', 'genus')


@dataclass
class Group:
    """A named group, which holds the species numbered `first` to `last`."""

    name: str
    rank: int
    first: int
    last: int


def number_species(connection: duckdb.DuckDBPyConnection) -> int:
    """Numbers the species in tree order, so that any group is one run of numbers. Returns how many there are."""
    path = ', '.join(COLUMNS)
    connection.execute(f"""create table species as
        select species, {path}, (row_number() over (order by {path}, species) - 1)::uinteger as number
        from (select species, {', '.join(f'any_value({column}) as {column}' for column in COLUMNS)}
              from counts group by species)""")
    return connection.execute('select count(*) from species').fetchone()[0]


def all_groups(connection: duckdb.DuckDBPyConnection, species_count: int) -> list[Group]:
    """Every group, each before the ones inside it."""
    groups = [Group('Life', 0, 0, species_count - 1)]
    for rank, column in enumerate(COLUMNS, start=1):
        rows = connection.execute(f"""select {column}, min(number), max(number) from species
            where {column} is not null group by {', '.join(COLUMNS[:rank])}""").fetchall()
        groups += [Group(name, rank, first, last) for name, first, last in rows]
    return sorted(groups, key=lambda group: (group.first, group.rank))


def parents_of(groups: list[Group]) -> list[int]:
    """Each group's place in the list of the smallest group around it, -1 for all life."""
    parents, around = [], []
    for place, group in enumerate(groups):
        while around and (groups[around[-1]].last < group.first or groups[around[-1]].rank >= group.rank):
            around.pop()
        parents.append(around[-1] if around else -1)
        around.append(place)
    return parents


def row_ranges(groups: list[Group], row_species: np.ndarray) -> np.ndarray:
    """Where each group's rows start and stop, in rows sorted by species."""
    firsts = np.array([group.first for group in groups], row_species.dtype)
    lasts = np.array([group.last for group in groups], row_species.dtype)
    return np.column_stack(
        [np.searchsorted(row_species, firsts, 'left'), np.searchsorted(row_species, lasts, 'right')]
    )
