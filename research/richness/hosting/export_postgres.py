"""Copies two sections of the ClickHouse tables to files for postgres.sql. Usage: python export_postgres.py OUTPUT_DIR [URL]"""

import sys
import urllib.request

from views import view_ranges

URL = sys.argv[2] if len(sys.argv) > 2 else 'http://127.0.0.1:8123/'
BRITAIN_AND_IRELAND = (-11, 49.5, 2, 61)
CHUNK = 1 << 20
SIGNED = 'toInt32(species - 2147483648)'  # Postgres has no unsigned 32-bit numbers


def braces(column: str) -> str:
    """An array written the way Postgres reads one."""
    return f"concat('{{', arrayStringConcat({column}, ','), '}}')"


QUERIES = {
    'lists': f"""select grp, cell, length(species_here), {braces('records_here')}, {braces('species_here')} from
        (select grp, cell, groupArray(records) records_here, groupArray({SIGNED}) species_here from counts5 where grp > 0 group by grp, cell)
        order by grp, cell format TSV settings max_bytes_before_external_group_by = 3000000000""",
    'britain': f"""select cell, {SIGNED}, records, latest, grp from counts6
        where {view_ranges(BRITAIN_AND_IRELAND, 5, 6)} order by grp, cell format TSV""",
}


def main() -> None:
    """Writes lists.tsv and britain.tsv."""
    for name, query in QUERIES.items():
        with urllib.request.urlopen(URL, data=query.encode(), timeout=600) as rows, open(f'{sys.argv[1]}/{name}.tsv', 'wb') as file:
            while chunk := rows.read(CHUNK):
                file.write(chunk)


if __name__ == '__main__':
    main()
