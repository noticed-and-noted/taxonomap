/** The areas' figures as a CSV file, for a spreadsheet. */
import { round } from '~/lib/gbif/params';
import type { EqualDraw } from './compare';
import type { AreaSummary } from './data';
import type { AreaSize } from './model';

/** One area's figures; those still loading, or that failed, are left empty in the file. */
export interface AreaFigures {
  name: string;
  size: AreaSize;
  summary: AreaSummary | null;
}

const FIGURE_DECIMALS = 3;

/** Records for each square kilometre. */
export function recordDensity(records: number, km2: number): number {
  return records / km2;
}

/** A cell quoted where it needs to be; one a spreadsheet would run as a formula gets a leading apostrophe. */
function csvCell(value: string | number | null): string {
  if (value === null) return '';
  if (typeof value === 'number') return String(round(value, FIGURE_DECIMALS));
  const text = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The areas' figures as CSV, a row for each area. */
export function areasCsv(areas: readonly AreaFigures[], equal: EqualDraw | null): string {
  const header = ['Area', 'Size km2', 'Perimeter km', 'Records', 'Species', 'Threatened species', 'Records per km2'];
  if (equal) header.push(`Species in ${equal.draw} records`);
  const rows = areas.map(({ name, size, summary }, index) => {
    const figures = summary
      ? [summary.records, summary.species, summary.threatened, recordDensity(summary.records, size.km2)]
      : [null, null, null, null];
    return [name, size.km2, size.perimeterKm, ...figures, ...(equal ? [equal.species[index] ?? null] : [])];
  });
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}
