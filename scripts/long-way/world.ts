/** Bakes the board: how much of each cell is land, how well it is recorded, its name, and the world's weather. */
import { readFile } from 'node:fs/promises';
import { cellAt, grid, type Cell } from '~/lib/long-way/grid';
import { toVector } from '~/lib/long-way/vectors';
import { coastLines, landRings, rasterise, RASTER_HEIGHT, RASTER_STEP, RASTER_WIDTH } from './land';
import { packCells } from './species';
import { cached, recordedPlaces } from './tiles';

const MONTHS = 12;
/** ERA5's grid: longitudes from 0° and latitudes from the South Pole, this many degrees apart. */
const CLIMATE_STEP = 1.5;
/** The game's own weather grid, coarse enough to be small and fine enough for the trade winds. */
const WEATHER_STEP = 5;
/** Winds are kept in half metres a second, to fit a byte. */
const WIND_SCALE = 2;
const ICE_COVER = 0.5;
const TOP_DIGIT = 9;

/** Values by month, longitude and latitude. */
type Climate = Record<'east' | 'north' | 'celsius' | 'ice', number[][][]>;

const climateAt = (values: number[][], lng: number, lat: number) =>
  values[Math.round((lng + 360) / CLIMATE_STEP) % (360 / CLIMATE_STEP)]![Math.round((lat + 90) / CLIMATE_STEP)]!;

/** The share of each cell that is land, as a digit from 0 (all sea) to 9 (all land). */
function landDigits(raster: Uint8Array): string {
  const totals = grid().map(() => ({ land: 0, all: 0 }));
  let near = 0;
  for (let row = 0; row < RASTER_HEIGHT; row++) {
    const lat = 90 - (row + 0.5) * RASTER_STEP;
    const area = Math.cos((lat * Math.PI) / 180);
    for (let column = 0; column < RASTER_WIDTH; column++) {
      near = cellAt(toVector((column + 0.5) * RASTER_STEP - 180, lat), near).index;
      totals[near]!.all += area;
      totals[near]!.land += area * raster[row * RASTER_WIDTH + column]!;
    }
  }
  return totals.map(({ land, all }) => Math.round((land / all) * TOP_DIGIT)).join('');
}

/** How many records of anything each cell has, as the number of digits in the count (0 for none). */
async function effortDigits(): Promise<string> {
  const totals = grid().map(() => 0);
  for (const place of await recordedPlaces()) totals[cellAt(toVector(place.lng, place.lat)).index]! += place.total;
  return totals.map((total) => (total === 0 ? 0 : Math.min(TOP_DIGIT, `${total}`.length))).join('');
}

/** One weather value for every place on the game's grid, month by month, a signed byte each. */
function packWeather(values: number[][][], scale: number): string {
  const bytes: number[] = [];
  for (let month = 0; month < MONTHS; month++) {
    for (let lat = -90 + WEATHER_STEP / 2; lat < 90; lat += WEATHER_STEP) {
      for (let lng = -180 + WEATHER_STEP / 2; lng < 180; lng += WEATHER_STEP) {
        bytes.push(Math.round(climateAt(values[month]!, lng, lat) * scale));
      }
    }
  }
  return Buffer.from(Int8Array.from(bytes).buffer).toString('base64');
}

/** The months each cell is mostly under sea ice. */
function iceMonths({ ice }: Climate): string {
  const found = new Map<number, number>();
  for (const { index, lng, lat } of grid()) {
    const months = ice.reduce(
      (bits, values, month) => (climateAt(values, lng, lat) > ICE_COVER ? bits | (1 << month) : bits),
      0,
    );
    if (months) found.set(index, months);
  }
  return packCells(found);
}

interface PlaceLayer {
  type: string;
  title: string;
}

/** Names in GBIF's place layers that read oddly in a sentence, as they should read. */
const PLACE_NAMES: Readonly<Record<string, string>> = {
  'Andaman or Burma Sea': 'the Andaman Sea',
  'Andaman and Nicobar': 'the Andaman and Nicobar Islands',
  Azores: 'the Azores',
  'Baffin Bay': 'Baffin Bay',
  'Balearic (Iberian Sea)': 'the Balearic Sea',
  'Barentsz Sea': 'the Barents Sea',
  'Bass Strait': 'Bass Strait',
  'Central African Republic': 'the Central African Republic',
  'Chinese Taipei': 'Taiwan',
  Comores: 'the Comoros',
  'Democratic Republic of the Congo': 'DR Congo',
  'Dominican Republic': 'the Dominican Republic',
  'Eastern China Sea': 'the East China Sea',
  Faeroe: 'the Faroe Islands',
  'Federal Republic of Somalia': 'Somalia',
  Galapagos: 'the Galápagos Islands',
  'Hudson Bay': 'Hudson Bay',
  "Irish Sea and St. George's Channel": 'the Irish Sea',
  'Isle of Man': 'the Isle of Man',
  'Japan Sea': 'the Sea of Japan',
  'Joint regime area: South Korea / Japan': 'South Korea',
  Kerguélen: 'the Kerguelen Islands',
  'Line Group': 'the Line Islands',
  Maldives: 'the Maldives',
  'Mediterranean Sea - Eastern Basin': 'the eastern Mediterranean',
  'Mediterranean Sea - Western Basin': 'the western Mediterranean',
  México: 'Mexico',
  Netherlands: 'the Netherlands',
  Philippines: 'the Philippines',
  'Phoenix Group': 'the Phoenix Islands',
  Pitcairn: 'the Pitcairn Islands',
  'Republic of Mauritius': 'Mauritius',
  'Republic of the Congo': 'the Republic of the Congo',
  Seychelles: 'the Seychelles',
  'Seto Naikai or Inland Sea': 'the Inland Sea',
  'South Georgia and the South Sandwich Islands': 'South Georgia',
  'The Northwestern Passages': 'the Northwest Passage',
  'Tristan Da Cunha': 'Tristan da Cunha',
  'United Kingdom': 'the United Kingdom',
  'United States': 'the United States',
  'United Arab Emirates': 'the United Arab Emirates',
};
const seaName = (title: string) => PLACE_NAMES[title] ?? `the ${title}`;
const placeName = (title: string) =>
  PLACE_NAMES[title] ?? (/ Islands$|^Bahamas/.test(title) ? `the ${title.replace(', The', '')}` : title);

/** What to call a place: a region and country on land, a sea and whose waters it is at sea. */
function nameFrom(layers: readonly PlaceLayer[]): string {
  const titleOf = (type: string) => layers.find((layer) => layer.type === type)?.title;
  const [region, country] = [titleOf('GADM1'), titleOf('GADM0')];
  if (country) return region && region !== country ? `${region}, ${placeName(country)}` : placeName(country);
  const [sea, waters] = [titleOf('IHO'), titleOf('Political')];
  if (!sea) return waters ? placeName(waters) : '';
  return waters ? `${seaName(sea)}, off ${placeName(waters)}` : seaName(sea);
}

async function cellName({ lng, lat }: Cell): Promise<string> {
  const body = await cached(`https://api.gbif.org/v1/geocode/reverse?lat=${lat.toFixed(3)}&lng=${lng.toFixed(3)}`);
  return body.length ? nameFrom(JSON.parse(body.toString()) as PlaceLayer[]) : '';
}

/** Every cell's name, as a list of different names and each cell's place in it. */
async function placeNames(): Promise<{ names: string[]; nameOf: number[] }> {
  const cellNames = await Promise.all(grid().map(cellName));
  const names = [...new Set(cellNames)];
  const places = new Map(names.map((name, index) => [name, index]));
  return { names, nameOf: cellNames.map((name) => places.get(name)!) };
}

/**
 * Everything about the board that doesn't depend on who is travelling.
 * @param climateFile What climate.py wrote.
 * @param landFile world-atlas's land-50m.json, for how much of a cell is land.
 * @param coastFile world-atlas's land-110m.json, for the coast that is drawn.
 */
export async function bakeWorld(climateFile: string, landFile: string, coastFile: string) {
  const climate = JSON.parse(await readFile(climateFile, 'utf8')) as Climate;
  return {
    land: landDigits(rasterise(await landRings(landFile))),
    effort: await effortDigits(),
    ice: iceMonths(climate),
    wind: { east: packWeather(climate.east, WIND_SCALE), north: packWeather(climate.north, WIND_SCALE) },
    celsius: packWeather(climate.celsius, 1),
    coast: coastLines(await landRings(coastFile)),
    ...(await placeNames()),
  };
}
