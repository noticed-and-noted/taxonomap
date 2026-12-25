/** How GIS mode writes its measurements. */
import { distance } from '~/lib/format';
import type { LngLat } from '~/lib/gbif/params';
import { amountText } from '~/lib/gis/words';
import { areaKm2, pathLengthKm, type DrawnShape } from './model';

const HECTARES_PER_KM2 = 100;
const METRES_PER_KM = 1000;
/** Below this, km² would need decimals to say anything, so hectares are used. */
const MIN_KM2 = 1;
const SIGNIFICANT_DIGITS = 3;
const LARGE_KM2 = 1000;
/** From here on the whole number is too long for the panel. */
const SHORTENED_KM2 = 100_000;

const smallNumber = new Intl.NumberFormat('en', { maximumSignificantDigits: SIGNIFICANT_DIGITS });
const wholeNumber = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });

/** Three figures for a small number ("0.42", "12.3"), whole for a large one ("12,346"). */
function measured(value: number): string {
  return value < LARGE_KM2 ? smallNumber.format(value) : wholeNumber.format(value);
}

/** The ground covered: "42.1 ha", "12.3 km²", "12,346 km²", "794K km²". */
export function sizeText(km2: number): string {
  if (km2 >= SHORTENED_KM2) return `${amountText(km2)} km²`;
  return km2 < MIN_KM2 ? `${measured(km2 * HECTARES_PER_KM2)} ha` : `${measured(km2)} km²`;
}

/** Records for each square kilometre, without the unit: "0.42". */
export const densityText = (recordsPerKm2: number): string => measured(recordsPerKm2);

/** From here on, a tenth of a kilometre says nothing. */
const LONG_KM = 100;

/** A distance: "850 m", "58.3 km", "1,204 km". */
export function lengthText(km: number): string {
  return km < LONG_KM ? distance(km * METRES_PER_KM) : `${wholeNumber.format(km)} km`;
}

/** How long a line is. */
export const lineText = (places: readonly LngLat[]): string => lengthText(pathLengthKm(places));

/** How big something drawn is: an area's ground, or a line's length. */
export function shapeText(shape: DrawnShape): string {
  return shape.kind === 'line' ? lineText(shape.corners) : sizeText(areaKm2(shape));
}
