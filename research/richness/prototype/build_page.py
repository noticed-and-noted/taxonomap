"""Puts the model into the prototype page. Usage: python prototype/build_page.py OUTPUT_DIR [WORLD_SECTION_HTML]"""

import pathlib
import sys

HERE = pathlib.Path(__file__).parent


def main(output: str, world: str = '') -> None:
    """Writes the finished page beside its data."""
    model = (HERE / 'nest.js').read_text(encoding='utf-8').replace('export function', 'function')
    page = (HERE / 'page.html').read_text(encoding='utf-8').replace('/*NEST*/', model)
    section = pathlib.Path(world).read_text(encoding='utf-8') if world else ''
    pathlib.Path(output, 'index.html').write_text(page.replace('<!--WORLD-->', section), encoding='utf-8')


if __name__ == '__main__':
    main(*sys.argv[1:])
