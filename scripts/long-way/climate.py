"""
Averages ERA5's 1990-2017 climatology by month, for the world bake: wind, temperature and sea ice.

    pip install numpy numcodecs
    python scripts/long-way/climate.py .cache/long-way/climate.json

Source: WeatherBench 2's public copy of ECMWF's ERA5 (Copernicus Climate Change Service).
"""

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen

import numpy as np
from numcodecs import Blosc

STORE = (
    "https://storage.googleapis.com/weatherbench2/datasets/era5-hourly-climatology/"
    "1990-2017_6h_240x121_equiangular_with_poles_conservative.zarr"
)
# Each chunk holds 4 times of day, 30 days, 240 longitudes and 121 latitudes (from the South Pole).
CHUNK_SHAPE = (4, 30, 240, 121)
CHUNK_COUNT = 13
DAYS = 366
MONTH_STARTS = np.cumsum([0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31])
FREEZING_KELVIN = 273.15


def read_chunk(variable: str, index: int) -> np.ndarray:
    raw = urlopen(f"{STORE}/{variable}/0.{index}.0.0").read()
    return np.frombuffer(Blosc().decode(raw), "<f4").reshape(CHUNK_SHAPE)


def monthly_mean(variable: str) -> np.ndarray:
    with ThreadPoolExecutor(8) as pool:
        chunks = list(pool.map(lambda index: read_chunk(variable, index), range(CHUNK_COUNT)))
    # Land has no sea ice at all, which the data marks as "not a number".
    daily = np.nan_to_num(np.concatenate(chunks, axis=1)[:, :DAYS]).mean(axis=0)
    return np.stack([daily[start:end].mean(axis=0) for start, end in zip(MONTH_STARTS, MONTH_STARTS[1:])])


def main(output_file: str) -> None:
    climate = {
        "east": monthly_mean("10m_u_component_of_wind"),
        "north": monthly_mean("10m_v_component_of_wind"),
        "celsius": monthly_mean("2m_temperature") - FREEZING_KELVIN,
        "ice": monthly_mean("sea_ice_cover"),
    }
    with open(output_file, "w") as output:
        json.dump({name: np.round(values, 2).tolist() for name, values in climate.items()}, output)


main(sys.argv[1])
