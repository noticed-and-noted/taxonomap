"""Packs baked tiles into the files the site serves, few enough for its host.

Usage: python pack.py TILES_DIR OUTPUT_DIR SNAPSHOT VERSION POLES_FILE

TILES_DIR is bake.py's output, and VERSION names the folder in OUTPUT_DIR, so it must change whenever the tiles do.
Cloudflare Pages allows 20,000 files a site and the world has millions of tiles, so tiles near each other share a file.
A file holds the tiles of one zoom under one coarser tile: the coarsest whose tiles together are no larger than a limit,
which is the least that keeps the files under MOST_FILES. Sea takes few files and cities many, all of a similar size.

A file, VERSION/zoom/over/x-y.bin, where `over` is the zoom of the tile that covers it, starts with how many tiles it
holds. Then come each one's place in the file's square, row by row, and its length, then the tiles. Every number is 32
bits, low byte first. index.json names the files. `src/lib/map/dotTiles.ts` reads them.

A group of life's files are packed the same way, in a folder of its own with its own index, VERSION/birds/index.json.
The main index names those folders, and POLES_FILE, poles.py's output, which is copied beside them.
"""

import json
import shutil
import sys
from pathlib import Path

import numpy as np

from bake import EVERYTHING, GROUPS

FORMAT = 2
FINEST = 12
# For all the dots, and again for the groups' together.
MOST_FILES = 18_000
# The least worth a request of its own.
LEAST_LIMIT = 100_000
LIMIT_STEP = 1.1
# A tile alone in its file, or a file of any size, must be under what Cloudflare Pages takes.
MOST_BYTES = 25 * 2**20

ENTRY_BYTES = 8


class Zoom:
    """One zoom's tiles, as bake.py left them: where each is, and which file covers it."""

    def __init__(self, folder: Path, zoom: int) -> None:
        self.zoom = zoom
        sources = sorted(folder.glob('*.npy'))
        tables = [np.load(source).astype(np.int64) for source in sources]
        self.blobs = [np.memmap(source.with_suffix('.tiles'), np.uint8, 'r') for source in sources]
        self.blob = np.repeat(np.arange(len(tables)), [len(table) for table in tables])
        self.start = np.concatenate([np.cumsum(table[:, 2]) - table[:, 2] for table in tables])
        self.across, self.down, self.length = np.concatenate(tables).T

    def cover(self, limit: int) -> np.ndarray:
        """The zoom of the tile whose file each tile goes in, the coarsest whose tiles fit the limit."""
        over = np.full(len(self.length), self.zoom)
        is_open = np.ones(len(self.length), bool)
        for coarse in range(self.zoom):
            keys = self.across >> self.zoom - coarse << FINEST | self.down >> self.zoom - coarse
            _, group = np.unique(keys, return_inverse=True)
            fits = is_open & (np.bincount(group, self.length + ENTRY_BYTES)[group] <= limit)
            over[fits] = coarse
            is_open &= ~fits
        return over

    def files(self, limit: int) -> np.ndarray:
        """A number for each tile's file, made of its covering tile's zoom, column and row."""
        over = self.cover(limit)
        shift = self.zoom - over
        return over << 2 * FINEST | self.across >> shift << FINEST | self.down >> shift


def write_zoom(tiles: Zoom, limit: int, folder: Path) -> dict[int, list[str]]:
    """Writes a zoom's files, and names them by the zoom of the tile that covers each."""
    files = tiles.files(limit)
    shift = tiles.zoom - (files >> 2 * FINEST)
    inside = (1 << shift) - 1
    place = (tiles.down & inside) << shift | tiles.across & inside
    order = np.lexsort((place, files))
    names: dict[int, list[str]] = {}
    for held in np.split(order, np.flatnonzero(np.diff(files[order])) + 1):
        file = int(files[held[0]])
        over, across, down = file >> 2 * FINEST, file >> FINEST & (1 << FINEST) - 1, file & (1 << FINEST) - 1
        entries = np.stack([place[held], tiles.length[held]], axis=1).astype('<u4').tobytes()
        content = b''.join(
            tiles.blobs[blob][start : start + length].tobytes()
            for blob, start, length in zip(tiles.blob[held], tiles.start[held], tiles.length[held])
        )
        target = folder / str(over) / f'{across}-{down}.bin'
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.write_bytes(np.array([len(held)], '<u4').tobytes() + entries + content) > MOST_BYTES:
            raise ValueError(f'{target} is too large to serve')
        names.setdefault(over, []).append(f'{across}-{down}')
    return names


def smallest_limit(zooms: list[Zoom]) -> int:
    """The least size to fill files to that keeps them under MOST_FILES."""
    limit = LEAST_LIMIT
    while sum(len(np.unique(tiles.files(limit))) for tiles in zooms) > MOST_FILES:
        limit = int(limit * LIMIT_STEP)
    return limit


def zooms_of(source: Path) -> list[Zoom]:
    """Every zoom's tiles of a set."""
    return [Zoom(source / str(zoom), zoom) for zoom in range(FINEST + 1)]


def write_set(zooms: list[Zoom], limit: int, source: Path, folder: Path) -> dict:
    """Writes the files of a set's every zoom, and gives what its index says: its totals and its files' names."""
    names = {}
    for tiles in zooms:
        names[tiles.zoom] = write_zoom(tiles, limit, folder / str(tiles.zoom))
        count = sum(map(len, names[tiles.zoom].values()))
        size = f'{tiles.length.sum() / 1e6:.1f} MB, largest tile {tiles.length.max() / 1e3:.0f} kB'
        print(f'{source.name} zoom {tiles.zoom}: {len(tiles.length):,} tiles, {count:,} files, {size}', flush=True)
    return dict(json.loads((source / 'totals.json').read_text()), files=names)


def write_json(path: Path, content: dict) -> None:
    """Writes JSON with no spaces."""
    path.write_text(json.dumps(content, separators=(',', ':')))


def pack(source: Path, output: Path, snapshot: str, version: str, poles: Path) -> None:
    """Writes the files of all the dots and of each group's, then the index that names them."""
    zooms = zooms_of(source / EVERYTHING)
    everything = write_set(zooms, smallest_limit(zooms), source / EVERYTHING, output / version)

    groups = {name: zooms_of(source / name) for name in GROUPS}
    limit = smallest_limit([tiles for zooms in groups.values() for tiles in zooms])
    folders = {name: f'{version}/{name}' for name in groups}
    for name, group_zooms in groups.items():
        index = write_set(group_zooms, limit, source / name, output / folders[name])
        write_json(output / folders[name] / 'index.json', index)

    poles_path = f'{version}/poles.json'
    shutil.copyfile(poles, output / poles_path)
    held = dict(**everything, groups=folders, poles=poles_path)
    write_json(output / 'index.json', dict(format=FORMAT, version=version, snapshot=snapshot, **held))


if __name__ == '__main__':
    tiles_dir, output_dir, snapshot_date, version_name, poles_file = sys.argv[1:]
    pack(Path(tiles_dir), Path(output_dir), snapshot_date, version_name, Path(poles_file))
