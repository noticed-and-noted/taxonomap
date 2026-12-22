# Species richness and coverage from GBIF

The code behind `paper/paper.pdf`. `PROTOCOL.md` holds the tests and pass criteria, written before the held-out regions were scored, and a log of what changed.

Needs Python 3.11 or later with the packages in `requirements.txt`, DuckDB's `h3` and `httpfs` extensions, and about 60 GB of free disk for the extracted records. Raw data and results are not committed.

## Order to run

1. `extract_regions.py RECORDS_DIR WORKER WORKERS`: copies six regions out of the public GBIF snapshot.
2. `prepare_visits.py REGION RECORDS_DIR VISITS_DIR`: one table of species by visit for each region.
3. `test_estimators.py`: checks the formulas against published worked examples.
4. `thinning_test.py`, `atlas_test.py`, `simulation_test.py`: the three tests in the protocol.
5. `criteria.py THINNING_CSV ATLAS_CSV`: the pass criteria.
6. `units_test.py`, `input_test.py`, `ranking_test.py`, `species_test.py`: extra tests, most of them not in the protocol.
7. `live_test.py`: times NEST on live GBIF counts.
8. `global_counts.py`, then `global_map.py`: every cell on Earth.
9. `hosting/`, for the section on hosting: `count_snapshot.py`, then `clickhouse.sql`, `export_postgres.py` and `postgres.sql`, then the `time_*.py` scripts and `check_sizes.py`. Needs a local ClickHouse and Postgres, and `psycopg2-binary`.
10. `cleaning/`, for the stricter coordinate cleaning: `reference_points.py`, `count_flagged.py`, `compare_sizes.py` and `map_level.py`. Needs `rdata`. The paper's world map uses the `coordinates` level.
11. `make_figures.py`, then `typst compile paper/paper.typ`.

Each script's first lines give its arguments.

## Where things are

- `estimators.py`: methods that use a cell's own records. `diversity.py`: Hill numbers and richness at a fixed coverage.
- `neighbours.py`: Frescalo, the occupancy model, Taxonomap's neighbour level and NEST.
- `prototype/`: NEST in JavaScript, and the page that shows it on a map.

This folder is separate from the app. Nothing in `src/` uses it.
