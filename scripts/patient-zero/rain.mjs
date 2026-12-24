/**
 * Averages ERA5's 1990-2017 rainfall over the year, for Patient Zero's world:
 *
 *     npm install --prefix .cache/patient-zero numcodecs
 *     node scripts/patient-zero/rain.mjs .cache/patient-zero/rain.json
 *
 * Writes millimetres a year by longitude (from 0°) and latitude (from the South Pole), 1.5° apart.
 * Source: WeatherBench 2's public copy of ECMWF's ERA5 (Copernicus Climate Change Service).
 */
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const STORE =
  'https://storage.googleapis.com/weatherbench2/datasets/era5-hourly-climatology/' +
  '1990-2017_6h_240x121_equiangular_with_poles_conservative.zarr/total_precipitation_24hr';
/** Each chunk holds 4 times of day, 30 days, 240 longitudes and 121 latitudes. */
const [TIMES, CHUNK_DAYS, LONGITUDES, LATITUDES] = [4, 30, 240, 121];
const CHUNK_COUNT = 13;
const DAYS = 366;
const MM_PER_METRE = 1000;
const PLACES = LONGITUDES * LATITUDES;

const { default: Blosc } = await import(resolve('.cache/patient-zero/node_modules/numcodecs/dist/blosc.js'));

const totals = new Float64Array(PLACES);
for (let chunk = 0; chunk < CHUNK_COUNT; chunk++) {
  const response = await fetch(`${STORE}/0.${chunk}.0.0`);
  if (!response.ok) throw new Error(`Rain chunk ${chunk} didn't load (${response.status})`);
  const bytes = await new Blosc().decode(new Uint8Array(await response.arrayBuffer()));
  const metres = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / Float32Array.BYTES_PER_ELEMENT);
  const daysHere = Math.min(CHUNK_DAYS, DAYS - chunk * CHUNK_DAYS);
  metres.forEach((depth, index) => {
    if (Math.floor(index / PLACES) % CHUNK_DAYS < daysHere) totals[index % PLACES] += (depth * MM_PER_METRE) / TIMES;
  });
}

const rows = Array.from({ length: LONGITUDES }, (_item, column) =>
  Array.from(totals.subarray(column * LATITUDES, (column + 1) * LATITUDES), Math.round),
);
await writeFile(process.argv[2], JSON.stringify(rows));
