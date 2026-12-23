/** How Areas mode writes its measurements. */
import { distance } from '~/lib/format';
import type { AreaSize } from './model';

const HECTARES_PER_KM2 = 100;
const METRES_PER_KM = 1000;
/** Below this, km² would need decimals to say anything, so hectares are used. */
const MIN_KM2 = 1;
const SIGNIFICANT_DIGITS = 3;
const LARGE_KM2 = 1000;

const smallNumber = new Intl.NumberFormat('en', { maximumSignificantDigits: SIGNIFICANT_DIGITS });
const wholeNumber = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });

/** Three figures for a small number ("0.42", "12.3"), whole for a large one ("12,346"). */
function measured(value: number): string {
  return value < LARGE_KM2 ? smallNumber.format(value) : wholeNumber.format(value);
}

/** The ground covered: "42.1 ha", "12.3 km²", "12,346 km²". */
export function sizeText(km2: number): string {
  return km2 < MIN_KM2 ? `${measured(km2 * HECTARES_PER_KM2)} ha` : `${measured(km2)} km²`;
}

/** The length of the edge: "24.3 km around". */
export function perimeterText({ perimeterKm }: AreaSize): string {
  return `${distance(perimeterKm * METRES_PER_KM)} around`;
}

/** Records for each square kilometre: "0.42 per km²". */
export function densityText(recordsPerKm2: number): string {
  return `${measured(recordsPerKm2)} per km²`;
}
