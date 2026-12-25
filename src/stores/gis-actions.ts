/** What GIS mode's buttons do that takes more than one store: add the view or a file, zoom, and save figures. */
import { rectangleCorners } from '~/lib/areas/draft';
import { AreaImportError, fromGeoJson, toGeoJson } from '~/lib/areas/geojson';
import { cornersOf, PROBLEM_TEXT } from '~/lib/areas/model';
import type { NameHit } from '~/lib/gbif';
import type { LngLat } from '~/lib/gbif/params';
import { boxOf } from '~/lib/gis/places';
import { groupRef, loadCatalogue } from '~/lib/richness/catalogue';
import type { GeoBox } from '~/lib/richness/hexGrid';
import { saveFile } from '~/lib/util/saveFile';
import { $drawn, addItems, addShape, cancelDraft } from './drawn';
import { $gisMode, $gisNotice, $gisView, showGroup } from './gis';
import { $selection, boxOfSelection } from './gis-selection';
import { $flyTo } from './map-messages';
import { setMapMode } from './mode';

/** The largest file read: far more than any outline needs, and small enough not to stall the page. */
const MAX_FILE_BYTES = 10_000_000;
/** Room left round the edge of the view, as a share of it, so the area's outline can be seen. */
const VIEW_MARGIN = 0.05;
/** The closest a flight to a selection goes. */
const SELECTION_MAX_ZOOM = 12;

/** Flies the map to a rectangle. */
function flyToBox({ west, south, east, north }: GeoBox) {
  $flyTo.set({ kind: 'bounds', bbox: [west, south, east, north], maxZoom: SELECTION_MAX_ZOOM });
}

/** Zooms the map to what is selected. */
export function zoomToSelection(): void {
  const box = boxOfSelection($selection.get());
  if (box) flyToBox(box);
}

/** Adds what the map shows, clear of the panels, as an area. */
export function addView(): void {
  cancelDraft();
  const view = $gisView.get();
  if (!view) return;
  const { west, south, east, north } = view.box;
  const [across, up] = [(east - west) * VIEW_MARGIN, (north - south) * VIEW_MARGIN];
  const start: LngLat = [west + across, south + up];
  const problem = addShape({ kind: 'polygon', corners: rectangleCorners(start, [east - across, north - up]) });
  $gisNotice.set(problem && PROBLEM_TEXT[problem]);
}

/** Adds the areas in a GeoJSON file and shows them all; says in `$gisNotice` what it left out, or why it can't. */
export async function addFile(file: File): Promise<void> {
  cancelDraft();
  if (file.size > MAX_FILE_BYTES) {
    $gisNotice.set('That file is too large. Keep it under 10 MB.');
    return;
  }
  try {
    const { areas, notes } = fromGeoJson(await file.text(), $drawn.get());
    addItems(areas);
    flyToBox(boxOf(areas.flatMap(({ shape }) => cornersOf(shape))));
    $gisNotice.set(notes.join(' ') || null);
  } catch (failure) {
    $gisNotice.set(failure instanceof AreaImportError ? failure.message : 'That file could not be read.');
  }
}

/** Saves the areas and lines as GeoJSON. */
export function saveOutlines(): void {
  saveFile('taxonomap.geojson', JSON.stringify(toGeoJson($drawn.get())), 'application/geo+json');
}

/**
 * Picks a search result in GIS mode: a group the maps have becomes the layer showing. For anything else, such as a
 * species, the map goes back to Explore, which can show it.
 * @returns Whether it was dealt with here.
 */
export async function pickInGis({ scientificName, rank }: NameHit): Promise<boolean> {
  if (!$gisMode.get()) return false;
  // Without the catalogue no group can be found, and Explore still works.
  const catalogue = await loadCatalogue().catch(() => null);
  const table = catalogue?.table;
  const group = table?.names.findIndex(
    (name, index) => name === scientificName && table.ranks[table.rankOf[index]!] === rank.toLowerCase(),
  );
  if (table && group !== undefined && group >= 0) {
    showGroup(groupRef(table, group));
    return true;
  }
  setMapMode('explore');
  return false;
}
