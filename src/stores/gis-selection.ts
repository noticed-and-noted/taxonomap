/** What GIS mode's panel is on, and its records as GBIF is asked for them. */
import { computed } from 'nanostores';
import { areaFilter } from '~/lib/areas/data';
import { cornersOf, isArea, type LineShape, type MapArea, type MapItem } from '~/lib/areas/model';
import { polygonToWkt, type OccurrenceFilter } from '~/lib/gbif';
import { boxOf, hexesAtLevel, hexesOf, levelFor, type CountedHexes } from '~/lib/gis/places';
import { boxOutlines, isWholeWorld } from '~/lib/gis/view';
import type { HexLevel } from '~/lib/richness/groupMaps';
import { centreOf, hexesIn, ringNear, type GeoBox, type GridHex } from '~/lib/richness/hexGrid';
import { $drawn, $pickedHexes, $selectedItem } from './drawn';
import { $gisView } from './gis';

/** What the panel is on: picked hexagons first, then the selected area or line, else everything in view. */
export type Selection =
  | { kind: 'hexes'; hexes: readonly GridHex[] }
  | { kind: 'area'; item: MapArea }
  | { kind: 'line'; item: MapItem<LineShape> }
  | { kind: 'view' };

export const $selection = computed([$pickedHexes, $selectedItem], (hexes, item): Selection => {
  if (hexes.length) return { kind: 'hexes', hexes };
  if (!item) return { kind: 'view' };
  return isArea(item) ? { kind: 'area', item } : { kind: 'line', item: item as MapItem<LineShape> };
});

/** The rectangle round some hexagons, wide enough to hold any whose centres they do. */
function boxOfHexes(hexes: readonly GridHex[]): GeoBox {
  const [lng] = centreOf(hexes[0]!);
  return boxOf(hexes.flatMap((hex) => ringNear(hex, lng)));
}

/** The hexagons the panel counts; null for everything in view until the map says what that is. */
export const $countedHexes = computed([$selection, $gisView], (selection, view): CountedHexes | null => {
  if (selection.kind === 'hexes') {
    return { level: selection.hexes[0]!.level, hexes: [...selection.hexes], isAround: false };
  }
  if (selection.kind !== 'view') return hexesOf(selection.item.shape, levelFor(selection.item.shape));
  return view && { level: view.level, hexes: hexesIn(view.box, view.level), isAround: false };
});

/** The size of hexagon the map draws for the selection; null to follow the zoom. */
export const $drawnLevel = computed($selection, (selection): HexLevel | null => {
  if (selection.kind === 'hexes') return selection.hexes[0]!.level;
  return selection.kind === 'area' ? levelFor(selection.item.shape) : null;
});

/** The places of the hexagons of a level the selection takes in, so the map can dim the rest; null with none selected. */
export function placesAt(selection: Selection, level: HexLevel): ReadonlySet<number> | null {
  if (selection.kind === 'view') return null;
  if (selection.kind === 'hexes') return hexesAtLevel(selection.hexes, level, boxOfHexes(selection.hexes));
  return new Set(hexesOf(selection.item.shape, level).hexes.map(({ place }) => place));
}

/** The selection's records; null for a line, which has none of its own, and for the view until the map gives one. */
export const $selectionFilter = computed([$selection, $gisView], (selection, view): OccurrenceFilter | null => {
  if (selection.kind === 'line') return null;
  if (selection.kind === 'area') return areaFilter(selection.item.shape, {});
  if (selection.kind === 'hexes') {
    return { geometry: selection.hexes.map((hex) => polygonToWkt(ringNear(hex, centreOf(hex)[0]))) };
  }
  if (!view) return null;
  return isWholeWorld(view.box) ? {} : { geometry: boxOutlines(view.box) };
});

/** Each area's records, in the order they were drawn. */
export const $areaFilters = computed($drawn, (items) => items.filter(isArea).map((area) => areaFilter(area.shape, {})));

/** The rectangle to zoom to for the selection; null when it is the view itself. */
export function boxOfSelection(selection: Selection): GeoBox | null {
  if (selection.kind === 'view') return null;
  return selection.kind === 'hexes' ? boxOfHexes(selection.hexes) : boxOf(cornersOf(selection.item.shape));
}
