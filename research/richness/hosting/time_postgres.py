"""Times map queries on Postgres. Usage: python time_postgres.py CONNECTION. Run it with nothing else using the machine."""

import sys
import time

import numpy as np
import psycopg2

from views import BRITAIN, EXETER, neighbourhood, view_ranges

BIRDS, PLANTS = 1, 2
REPEATS = 7
# A size-6 id's size-5 parent, without the h3 extension: set the size field to 5 and the last used digit to 7.
PARENT = '(cell & ~(15::bigint << 52)) | (5::bigint << 52) | (7::bigint << 27)'


def added_up(group: int) -> str:
    """Species per hex worked out from one row per species and hex. Two steps: Postgres is slow at count(distinct)."""
    return (f'select parent, count(*), sum(total) from (select {PARENT} as parent, species, sum(records) as total from britain '
            f'where grp = {group} and {view_ranges(BRITAIN, 5, 6)} group by 1, 2) as found group by parent')


QUERIES = {
    'Britain, birds, species per hex': f'select cell, observed from lists where grp = {BIRDS} and {view_ranges(BRITAIN, 5, 5)}',
    'One hex and 18 neighbours, birds': f'select cell, species, records from lists where grp = {BIRDS} and cell in ({neighbourhood(EXETER)})',
    'One hex and 18 neighbours, plants': f'select cell, species, records from lists where grp = {PLANTS} and cell in ({neighbourhood(EXETER)})',
    'Britain, birds, added up from size 6': added_up(BIRDS),
    'Britain, plants, added up from size 6': added_up(PLANTS),
}


def main() -> None:
    """Prints each query's median time and rows, then the tables' sizes."""
    cursor = psycopg2.connect(sys.argv[1]).cursor()

    def ask(query: str) -> tuple[float, list]:
        started = time.perf_counter()
        cursor.execute(query)
        rows = cursor.fetchall()
        return (time.perf_counter() - started) * 1e3, rows

    for name, query in QUERIES.items():
        ask(query)
        runs = [ask(query) for _ in range(REPEATS)]
        print(f'{name}: {np.median([spent for spent, _ in runs]):.1f} ms, {len(runs[0][1])} rows')
    for table in ('lists', 'britain'):
        rows, size = ask(f"select count(*), pg_total_relation_size('{table}') from {table}")[1][0]
        print(f'{table}: {rows} rows, {size / 1e6:.0f} MB with its index')


if __name__ == '__main__':
    main()
