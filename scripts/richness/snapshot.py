"""GBIF's monthly snapshot of every occurrence, in its public storage bucket."""

import re
import sys
import urllib.request

BUCKET = 'https://gbif-open-data-eu-central-1.s3.eu-central-1.amazonaws.com'
REGION = 'eu-central-1'
TIMEOUT_SECONDS = 60


def _list(prefix: str, after: str = '') -> str:
    """One page of the bucket's listing, up to 1,000 entries."""
    query = f'list-type=2&prefix={prefix}&delimiter=/&start-after={after}'
    with urllib.request.urlopen(f'{BUCKET}/?{query}', timeout=TIMEOUT_SECONDS) as response:
        return response.read().decode()


def latest() -> str:
    """The newest snapshot's date, such as 2026-12-01."""
    return max(re.findall(r'<Prefix>occurrence/(\d{4}-\d\d-\d\d)/</Prefix>', _list('occurrence/')))


def parts_of(snapshot: str) -> list[str]:
    """The address of each of a snapshot's Parquet files."""
    prefix = f'occurrence/{snapshot}/occurrence.parquet/'
    keys: list[str] = []
    while True:
        page = re.findall(rf'<Key>({prefix}\d+)</Key>', _list(prefix, keys[-1] if keys else ''))
        if not page:
            return [f'{BUCKET}/{key}' for key in keys]
        keys += page


if __name__ == '__main__':
    sys.stdout.write(latest())
