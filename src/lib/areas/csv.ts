/** Rows of figures as a CSV file, for a spreadsheet. */
import { round } from '~/lib/gbif/params';

const FIGURE_DECIMALS = 3;

/** A cell quoted where it needs to be; one a spreadsheet would run as a formula gets a leading apostrophe. */
function csvCell(value: string | number): string {
  if (typeof value === 'number') return String(round(value, FIGURE_DECIMALS));
  const text = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Rows of cells as CSV. */
export function csvText(rows: readonly (readonly (string | number)[])[]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}
