/** Areas and lines as GeoJSON: saved for a GIS program such as QGIS, and read from a file one made. */
import type { LngLat } from '~/lib/gbif/params';
import { ringAreaKm2 } from '~/lib/map/ringArea';
import { tidyName } from './codec';
import {
  MAX_AREAS,
  MAX_CORNERS,
  nearestTurn,
  nextItemName,
  ringOf,
  shapeProblem,
  tidyShape,
  type AreaShape,
  type MapArea,
  type MapItem,
  isArea,
  cornersOf,
} from './model';
import { simplify } from './simplify';

/** What is drawn as a GeoJSON file, each with its name; a circle is saved as its outline, as GeoJSON has none. */
export function toGeoJson(
  items: readonly MapItem[],
): GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.LineString, { name: string }> {
  return {
    type: 'FeatureCollection',
    features: items.map((item) => ({ type: 'Feature', properties: { name: item.name }, geometry: geometryOf(item) })),
  };
}

function geometryOf(item: MapItem): GeoJSON.Polygon | GeoJSON.LineString {
  if (isArea(item)) return { type: 'Polygon', coordinates: [ringOf(item.shape)] };
  return { type: 'LineString', coordinates: cornersOf(item.shape).map((place) => [...place]) };
}

/** What a file held: the areas read, and what was changed or left out, in words for the viewer. */
export interface ImportedAreas {
  areas: MapArea[];
  notes: string[];
}

/** Thrown for a file with nothing to import; its message is for the viewer. */
export class AreaImportError extends Error {
  override name = 'AreaImportError';
}

/** A polygon as GeoJSON holds it: its outline, then any holes. */
type Rings = GeoJSON.Position[][];

/** A feature's polygons and name. */
interface FoundFeature {
  name: unknown;
  polygons: Rings[];
}

/** Whether a value is a plain object. */
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The features in a parsed file: a collection's, one feature or a bare geometry. */
function featuresIn(file: unknown): FoundFeature[] {
  if (!isObject(file)) return [];
  if (file['type'] === 'FeatureCollection' && Array.isArray(file['features']))
    return file['features'].flatMap(featuresIn);
  if (file['type'] === 'Feature') {
    const properties = isObject(file['properties']) ? file['properties'] : {};
    return [{ name: properties['name'] ?? properties['Name'], polygons: polygonsIn(file['geometry']) }];
  }
  return [{ name: undefined, polygons: polygonsIn(file) }];
}

/** A geometry's polygons; none for points, lines and anything unreadable. */
function polygonsIn(geometry: unknown): Rings[] {
  if (!isObject(geometry) || !Array.isArray(geometry['coordinates'])) return [];
  const coordinates = geometry['coordinates'] as unknown[];
  if (geometry['type'] === 'Polygon') return [coordinates as Rings];
  return geometry['type'] === 'MultiPolygon' ? (coordinates.filter(Array.isArray) as Rings[]) : [];
}

const MAX_LNG = 360;
const MAX_LAT = 90;

/** An outline's corners on one turn of the globe, or null if any isn't a longitude and latitude. */
function cornersFrom(ring: unknown): LngLat[] | null {
  if (!Array.isArray(ring)) return null;
  const corners: LngLat[] = [];
  for (const position of ring as unknown[]) {
    const [lng, lat] = Array.isArray(position) ? (position as unknown[]) : [];
    if (typeof lng !== 'number' || typeof lat !== 'number') return null;
    if (!(Math.abs(lng) <= MAX_LNG && Math.abs(lat) <= MAX_LAT)) return null;
    const last = corners.at(-1);
    corners.push([last ? nearestTurn(lng, last[0]) : lng, lat]);
  }
  return corners;
}

/** What reading a feature did to it, for the notes. */
interface ReadShape {
  shape: AreaShape;
  isReduced: boolean;
  isSimplified: boolean;
}

/** The largest polygon of a feature as an area's shape, or null if it can't be analysed. */
function readShape(polygons: Rings[]): ReadShape | null {
  const outlines = polygons.map((rings) => cornersFrom(rings[0])).filter((corners) => corners !== null);
  const largest = outlines.sort((left, right) => ringAreaKm2(right) - ringAreaKm2(left))[0];
  if (!largest) return null;
  const { corners } = tidyShape({ kind: 'polygon', corners: largest });
  const shape: AreaShape = { kind: 'polygon', corners: simplify(corners, MAX_CORNERS) };
  if (shapeProblem(shape)) return null;
  const hasHoles = polygons.some((rings) => rings.length > 1);
  return { shape, isReduced: polygons.length > 1 || hasHoles, isSimplified: shape.corners.length < corners.length };
}

/** What was changed or left out of a file, a line for each kind. */
function importNotes(read: readonly ReadShape[], skipped: number, overLimit: number): string[] {
  const notes: string[] = [];
  if (read.some((entry) => entry.isSimplified)) notes.push(`Outlines were simplified to ${MAX_CORNERS} corners.`);
  if (read.some((entry) => entry.isReduced)) {
    notes.push('Only the largest part of each area was kept, with any holes filled in.');
  }
  if (skipped) notes.push(`${skipped} of the file’s shapes could not be used.`);
  if (overLimit) notes.push(`${overLimit} more did not fit: there can be ${MAX_AREAS} areas at once.`);
  return notes;
}

/** The parsed file, or null for text that isn't JSON. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    // Not JSON: the caller says so in the viewer's words.
    return null;
  }
}

/**
 * Reads the areas in a GeoJSON file, to go after those already on the map.
 * @param existing The areas already on the map, which take up room and names.
 * @throws AreaImportError when there is nothing in it to analyse.
 */
export function fromGeoJson(text: string, existing: readonly MapItem[]): ImportedAreas {
  const features = featuresIn(parseJson(text));
  const read = features.map(({ name, polygons }) => ({ name, found: readShape(polygons) }));
  const usable = read.filter((entry): entry is { name: unknown; found: ReadShape } => entry.found !== null);
  if (!usable.length) {
    throw new AreaImportError(
      'No areas found. Choose a GeoJSON file with polygons in longitude and latitude (WGS 84).',
    );
  }
  const kept = usable.slice(0, Math.max(0, MAX_AREAS - existing.filter(isArea).length));
  const areas: MapArea[] = [];
  for (const { name, found } of kept) {
    const givenName = typeof name === 'string' ? tidyName(name) : '';
    areas.push({ name: givenName || nextItemName([...existing, ...areas]), shape: found.shape });
  }
  const notes = importNotes(
    kept.map((entry) => entry.found),
    features.length - usable.length,
    usable.length - kept.length,
  );
  return { areas, notes };
}
