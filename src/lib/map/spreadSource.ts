/**
 * Draws Spread's cells into a map's `spread` source. Moving on a year changes some cells' properties and few of their
 * outlines, so only the changes are sent: copying every outline to MapLibre's worker each year would hold up the page.
 */
import type { GeoJSONFeatureDiff, GeoJSONSource, GeoJSONSourceDiff } from 'maplibre-gl';

type Cells = GeoJSON.FeatureCollection;

/** The cells each source holds; a rebuilt style has a new source, which holds none of them. */
const drawnCells = new WeakMap<GeoJSONSource, Cells>();

const idOf = (cell: GeoJSON.Feature) => String(cell.properties?.['id']);

/** A cell's change of properties; null when they are the same. */
function propertyChange(before: GeoJSON.Feature, after: GeoJSON.Feature): GeoJSONFeatureDiff | null {
  const previous = before.properties ?? {};
  const next = after.properties ?? {};
  const changed = Object.keys(next).filter((key) => next[key] !== previous[key]);
  const removed = Object.keys(previous).filter((key) => !(key in next));
  if (!changed.length && !removed.length) return null;
  return {
    id: idOf(after),
    ...(removed.length && { removeProperties: removed }),
    addOrUpdateProperties: changed.map((key) => ({ key, value: next[key] })),
  };
}

/**
 * What turns one set of cells into another.
 * @returns The changes, or null when more than half the cells' outlines are new, so sending them all is as cheap.
 */
export function cellChanges(before: Cells, after: Cells): GeoJSONSourceDiff | null {
  const left = new Map(before.features.map((cell) => [idOf(cell), cell]));
  const add: GeoJSON.Feature[] = [];
  const update: GeoJSONFeatureDiff[] = [];
  for (const cell of after.features) {
    const id = idOf(cell);
    const known = left.get(id);
    if (known?.geometry !== cell.geometry) {
      // Stays in `left` if known, so its old outline is removed first.
      add.push(cell);
      continue;
    }
    left.delete(id);
    const change = propertyChange(known, cell);
    if (change) update.push(change);
  }
  if (add.length > after.features.length / 2) return null;
  return { remove: [...left.keys()], add, update };
}

/**
 * Puts cells in the source, sending only what changed since the last ones where it can.
 * @param source The map's `spread` source, whose features are identified by their `id` property.
 */
export function drawSpreadCells(source: GeoJSONSource, cells: Cells): void {
  const before = drawnCells.get(source);
  if (before === cells) return;
  drawnCells.set(source, cells);
  const changes = before && cells.features.length ? cellChanges(before, cells) : null;
  if (changes) void source.updateData(changes);
  else void source.setData(cells);
}
