"""Times estimates worked out on request: a view's counts from ClickHouse, then NEST or Frescalo for every hex in it.

Usage: python time_live_view.py [URL]. Run it with nothing else using the machine.
"""

import os
import sys
import time
import urllib.request
from io import StringIO
from multiprocessing import Pool
from pathlib import Path

import h3
import numpy as np
import pandas as pd

sys.path.append(str(Path(__file__).resolve().parent.parent))

from cells import RING_WEIGHTS
from neighbours import frescalo, nest
from views import BRITAIN, view_ranges

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8123/'
GROUPS = {'birds': 1, 'plants': 2, 'moths': 3}
SAMPLE = 400
MINIMUM_SPECIES, MINIMUM_NEIGHBOURS = 6, 4
counts: dict[int, pd.Series] = {}


def fetch(group: int) -> None:
    """Every species count in the view, keyed by cell."""
    query = f'select cell, species, records from counts5 where grp = {group} and {view_ranges(BRITAIN, 5, 5)} format TSV'
    with urllib.request.urlopen(URL, data=query.encode(), timeout=120) as response:
        rows = pd.read_csv(StringIO(response.read().decode()), sep='\t', names=['cell', 'species', 'records'])
    counts.clear()
    counts.update({cell: rows_here.set_index('species')['records'] for cell, rows_here in rows.groupby('cell')})


def estimate(job: tuple[int, str]) -> bool:
    """Runs one method for one hex, and says whether there was enough to go on."""
    cell, method = job
    home = h3.int_to_str(cell)
    around = [(home, 0)] + [(near, ring) for ring in (1, 2) for near in h3.grid_ring(home, ring)]
    known = [(h3.str_to_int(near), RING_WEIGHTS[ring]) for near, ring in around if h3.str_to_int(near) in counts]
    if len(counts[cell]) < MINIMUM_SPECIES or len(known) - 1 < MINIMUM_NEIGHBOURS:
        return False
    table = pd.concat([counts[near] for near, _ in known], axis=1).fillna(0).to_numpy(float)
    weights = np.array([weight for _, weight in known], float)
    (nest if method == 'nest' else frescalo)(table, weights)
    return True


def main() -> None:
    """Prints the time to fetch Britain's counts and to estimate every hex in it on all cores."""
    for name, group in GROUPS.items():
        started = time.time()
        fetch(group)
        fetched = time.time() - started
        cells = sorted(counts)
        chosen = np.random.default_rng(1).choice(cells, min(SAMPLE, len(cells)), replace=False)
        for method in ('nest', 'frescalo'):
            with Pool(os.cpu_count()) as pool:
                pool.map(abs, range(os.cpu_count()))
                started = time.time()
                usable = np.mean(pool.map(estimate, [(int(cell), method) for cell in chosen], chunksize=5))
                spent = (time.time() - started) * len(cells) / len(chosen)
            print(f'{name}, {method}: {len(cells)} hexes, {usable:.0%} usable, fetch {fetched:.1f} s, estimates {spent:.1f} s on {os.cpu_count()} cores')


if __name__ == '__main__':
    main()
