"""Times map queries on ClickHouse. Usage: python time_clickhouse.py [URL]. Run it with nothing else using the machine."""

import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from views import BRITAIN, EUROPE, EXETER, neighbourhood, random_views, view_ranges

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8123/'
BIRDS, PLANTS = 1, 2
REPEATS = 9
VIEWS = 300


def ask(query: str) -> tuple[float, bytes]:
    """Runs a query and returns its time in milliseconds and its answer."""
    started = time.perf_counter()
    with urllib.request.urlopen(URL, data=query.encode(), timeout=120) as response:
        answer = response.read()
    return (time.perf_counter() - started) * 1e3, answer


def view_query(group: int, size: int, view: tuple | None) -> str:
    """Species and records per hex, from the table already at that hex size."""
    where = view_ranges(view, size, size) if view else '1'
    return (f'select cell, count(), sum(records), max(latest) from counts{size} '
            f'where grp = {group} and {where} group by cell format RowBinary')


def rolled_up_query(group: int, size: int, view: tuple) -> str:
    """The same answer worked out from the finest table, to show what the per-size tables save."""
    return (f'select h3ToParent(cell, {size}) as parent, uniqExact(species), sum(records) from counts6 '
            f'where grp = {group} and {view_ranges(view, size, 6)} group by parent format RowBinary')


QUERIES = {
    'World, birds, size 3': view_query(BIRDS, 3, None),
    'Europe, birds, size 4': view_query(BIRDS, 4, EUROPE),
    'Europe, plants, size 4': view_query(PLANTS, 4, EUROPE),
    'Britain, birds, size 5': view_query(BIRDS, 5, BRITAIN),
    'Britain, plants, size 5': view_query(PLANTS, 5, BRITAIN),
    'Europe, birds, size 4, added up from size 6': rolled_up_query(BIRDS, 4, EUROPE),
    'One hex and 18 neighbours, plants': f'select cell, species, records from counts5 where grp = {PLANTS} and cell in ({neighbourhood(EXETER)}) format RowBinary',
    'Year range, birds, one in 16 areas, by year': f'select cell, uniqExact(species), sum(records) from years5 where grp = {BIRDS} and year between 2015 and 2024 group by cell format RowBinary',
    'Year range and visits, 1% of records': f'select h3ToParent(cell, 5) as parent, uniqExact(species), uniqExact(recorder, day) from records where grp = {BIRDS} and year between 2015 and 2024 group by parent format RowBinary',
}


def main() -> None:
    """Prints the median time of each query, then how many views a second the server answers."""
    for name, query in QUERIES.items():
        ask(query)
        runs = [ask(query) for _ in range(REPEATS)]
        print(f'{name}: {np.median([spent for spent, _ in runs]):.0f} ms, {len(runs[0][1]) / 1e3:.0f} kB')

    queries = [view_query(index % 3 + 1, 5, view) for index, view in enumerate(random_views(VIEWS))]
    for viewers in (1, 8, 32):
        started = time.time()
        with ThreadPoolExecutor(viewers) as pool:
            times = [spent for spent, _ in pool.map(ask, queries)]
        rate = VIEWS / (time.time() - started)
        print(f'{viewers} at once: {rate:.0f} views a second, median {np.median(times):.0f} ms, slowest 5% over {np.percentile(times, 95):.0f} ms')

    sizes = 'select table, sum(rows), sum(bytes_on_disk) from system.parts where active and database = currentDatabase() group by table order by table format TSV'
    print(ask(sizes)[1].decode())


if __name__ == '__main__':
    main()
