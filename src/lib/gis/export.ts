/** GIS mode's figures as a CSV file, a row for each area, or one for the view when nothing is drawn. */
import { areaCounts } from '~/lib/areaCounts';
import { csvText } from '~/lib/areas/csv';
import { areaFilter } from '~/lib/areas/data';
import { isArea, areaKm2, type MapItem } from '~/lib/areas/model';
import type { OccurrenceFilter } from '~/lib/gbif';
import { saveFile } from '~/lib/util/saveFile';
import { SHORT_RECORDING_LABELS } from '~/lib/stats/wording';
import { countSteps } from './coverage';
import { loadCoverage } from './loadCoverage';
import { hexesOf, levelFor, type CountedHexes } from './places';
import { sizeOfHexes } from './sizes';

/** What to save. */
export interface ExportRequest {
  items: readonly MapItem[];
  /** The group whose ratings are counted, as a link names it. */
  group: string | null;
  /** The view, saved when no area is drawn; null while an area or hexagons are selected. */
  view: { filter: OccurrenceFilter | null; counted: CountedHexes | null } | null;
}

/** Something the file has a row for. */
interface ExportRow {
  name: string;
  km2: number;
  filter: OccurrenceFilter;
  counted: CountedHexes;
  isView: boolean;
}

const STEPS_BEST_FIRST = [4, 3, 2, 1, 0] as const;

function rowsOf({ items, view }: ExportRequest): ExportRow[] {
  const areas = items.filter(isArea).map(({ name, shape }): ExportRow => ({
    name,
    km2: areaKm2(shape),
    filter: areaFilter(shape, {}),
    counted: hexesOf(shape, levelFor(shape)),
    isView: false,
  }));
  if (areas.length || !view?.filter || !view.counted) return areas;
  const { filter, counted } = view;
  return [{ name: 'Everything in view', km2: sizeOfHexes(counted.hexes), filter, counted, isView: true }];
}

/** One row's cells. */
async function cellsOf({ name, km2, filter, counted, isView }: ExportRow, group: string | null) {
  const { level, hexes } = counted;
  const [{ records, species }, coverage] = await Promise.all([
    areaCounts(filter),
    loadCoverage({ level, hexes, isSkippingSea: isView, groups: [group] }),
  ]);
  const { title, ratings } = coverage.groups[0]!;
  const counts = new Map(countSteps(coverage.hexes, ratings).map(({ step, count }) => [step, count]));
  const steps = STEPS_BEST_FIRST.map((step) => counts.get(step) ?? 0);
  return [name, km2, records, species, records / km2, title, coverage.hexes.length, ...steps];
}

/**
 * Saves the figures.
 * @throws GbifRequestError or GbifUnavailableError when GBIF cannot answer, Error when the maps can't be loaded.
 */
export async function saveFigures(request: ExportRequest): Promise<void> {
  const header = ['Name', 'Size km2', 'Records', 'Species', 'Records per km2', 'Group rated', 'Hexagons'];
  const steps = STEPS_BEST_FIRST.map((step) => `Hexagons: ${SHORT_RECORDING_LABELS[step].toLowerCase()}`);
  const rows = await Promise.all(rowsOf(request).map((row) => cellsOf(row, request.group)));
  saveFile('taxonomap-figures.csv', csvText([[...header, ...steps], ...rows]), 'text/csv');
}
