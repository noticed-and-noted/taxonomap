"""Finds the places with a record past the latitude where map tiles end, about 85°, near either pole.

Usage: python poles.py OUTPUT_FILE SNAPSHOT [PART...]

There are a couple of thousand, too few to need tiles, so the output is one JSON file: for each set of dots, as bake.py
names them, a list of its places, `[longitude, latitude, records]`. A place is a square this fine: `DECIMALS` decimal
places of a degree. The parts are the snapshot's own Parquet files, all of them if none is given. They say which
latitudes they hold, so most are passed over and little is read.
"""

import json
import sys
from pathlib import Path

from bake import EVERYTHING, GROUPS, SETS
from places import ISSUES, KIND, MOST_LATITUDE, connect
from snapshot import parts_of

DECIMALS = 4
# The pole itself is one place, whatever longitude a record gives it.
FIND = f"""select case when abs(decimallatitude) = 90 then 0 else round(decimallongitude, {DECIMALS}) end as lng,
        round(decimallatitude, {DECIMALS}) as lat, ({KIND})::utinyint as kind, count(*) as total
    from read_parquet($parts)
    where (decimallatitude >= {MOST_LATITUDE} or decimallatitude <= -{MOST_LATITUDE})
        and occurrencestatus = 'DETECTED' and abs(decimallatitude) <= 90
        and decimallongitude between -180 and 180
        and not list_has_any(coalesce(issue, []), {list(ISSUES)})
    group by all"""


def places_in(rows: list[tuple[float, float, int, int]], name: str) -> list[tuple[float, float, int]]:
    """A set's places, the busiest last so that they draw on top."""
    totals: dict[tuple[float, float], int] = {}
    for lng, lat, kind, total in rows:
        if name == EVERYTHING or kind in GROUPS[name]:
            totals[lng, lat] = totals.get((lng, lat), 0) + total
    return sorted(((*place, total) for place, total in totals.items()), key=lambda dot: (dot[2], dot))


def find_poles(output: Path, parts: list[str], is_remote: bool) -> None:
    """Writes every set's places near the poles."""
    rows = connect(is_remote, output.with_suffix('.spill')).execute(FIND, {'parts': parts}).fetchall()
    sets = {name: places_in(rows, name) for name in SETS}
    output.write_text(json.dumps(sets, separators=(',', ':')))
    print(f'poles: {len(sets[EVERYTHING]):,} places, {sum(total for *_, total in rows):,} records', file=sys.stderr)


if __name__ == '__main__':
    output_file, date, *given_parts = sys.argv[1:]
    find_poles(Path(output_file), given_parts or parts_of(date), not given_parts)
