/** A fake of the GBIF answers Analyse's Spread loads: cells by tile, records by year, and their failures. */
import type { Hex } from '~/lib/map/occGrid';

/** What the fake answers with and what it was asked, reset by `stubSpreadTiles`. */
export const gbif = {
  tileStatus: 200,
  countryYears: new Map<string, { count: number; years: Map<number, number> }>(),
  tilesAsked: [] as string[],
  yearFacets: null as { name: string; count: number }[] | null,
  facetFilters: [] as unknown[],
  /** Holds back the answers about a taxon until its promise settles, for loads that land out of order. */
  held: new Map<number, Promise<void>>(),
};

/** A cell with a total, its id standing for its place, just north-east of 0°, 0°. */
export function hex(id: string, total: number, home = true, years?: Record<string, number>): Hex {
  return {
    type: 'Feature',
    properties: { id, level: 4, total, home, ...(years && { years }) },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
        ],
      ],
    },
  };
}

/**
 * Cells by tile in the fake GBIF: the world tile has records near 0°, 0°, which fall in level-4 tile 8/7. There "a"
 * arrives slowly, "b" before the range, and "c" never reaches two (its records with no year don't count).
 */
export const TILE_CELLS: Record<string, Hex[]> = {
  '0/0/0': [hex('world', 14, true, { 1999: 5, 2000: 2, 2001: 1 }), hex('world', 9, false, { 2001: 9 })],
  '4/8/7': [
    hex('a', 2, true, { 2000: 1, 2001: 1 }),
    // Decoded without its years, as a tile might give it: it counts for nothing.
    hex('d', 1),
    hex('b', 5, true, { 1999: 5 }),
    hex('c', 1, true, { 0: 4, 2000: 1 }),
    hex('a', 9, false, { 2001: 9 }),
  ],
};

/** The level-4 tile holding the fake GBIF's records. */
export const RECORD_TILE = [{ x: 8, y: 7 }];

/** A taxon whose tiles, like a common one's at GBIF, carry no records by year. */
export const COMMON_TAXON = '999';

/** A small cell, its records by year left out, centred on a point. */
export function cellAt(id: string, total: number, [lng, lat]: [number, number]): Hex {
  const ring = [
    [lng - 0.1, lat - 0.1],
    [lng + 0.1, lat - 0.1],
    [lng + 0.1, lat + 0.1],
    [lng - 0.1, lat + 0.1],
    [lng - 0.1, lat - 0.1],
  ];
  return {
    type: 'Feature',
    properties: { id, level: 4, total, home: true, years: {} },
    geometry: { type: 'Polygon', coordinates: [ring] },
  };
}

/**
 * The common taxon's cells: "near" and "far" in its level-4 tile, and the whole world's records each year, which land
 * by "near", or nowhere near a cell (and so count for none). In 2000 a world cell also lands between "west" (1.2 cells
 * off) and "east" (1.3 cells off), both past the sharing radius, so its records go to "west" alone.
 */
Object.assign(TILE_CELLS, {
  'common 0/0/0': [cellAt('world', 20, [10, 10]), cellAt('world', 4, [30, 30])],
  'common 4/8/7': [
    cellAt('near', 12, [10, 10]),
    cellAt('far', 8, [30, 30]),
    cellAt('west', 1, [13.851562, 10.833306]),
    cellAt('east', 1, [15.860491, 10.833306]),
  ],
  'common 0/0/0 in 1500,1999': [cellAt('w10', 3, [10.2, 9.9])],
  'common 0/0/0 in 2000': [cellAt('w10', 1, [10.2, 9.9]), cellAt('w14', 2, [14.464286, 11.178402])],
  'common 0/0/0 in 2001': [cellAt('w30', 2, [30, 30]), cellAt('w60', 5, [60, 60])],
});

/** Stands in for `~/lib/map/hexDecoder`: a tile's bytes are its name in `TILE_CELLS`. */
export const hexDecoderFake = {
  decodeOffThread: async (data: ArrayBuffer, tile: unknown) => {
    // The real decoder posts the tile to a worker, which can't take a Vue proxy.
    structuredClone(tile);
    return TILE_CELLS[new TextDecoder().decode(data)] ?? [];
  },
};

/** The counts `~/lib/gbif` gives, in place of its own. */
export const countsFake = {
  occurrenceFacets: async (filter: { taxonKey?: number }) => {
    gbif.facetFilters.push(filter);
    const { yearFacets } = gbif;
    await gbif.held.get(filter.taxonKey ?? 0);
    return { count: 0, facets: yearFacets ? { year: yearFacets } : {} };
  },
  countryYearCounts: async (filter: unknown) => {
    gbif.facetFilters.push(filter);
    return gbif.countryYears;
  },
};

/** Answers each tile request with the tile's name, and starts the fake afresh. */
export function stubSpreadTiles(): void {
  Object.assign(gbif, { tileStatus: 200, tilesAsked: [], yearFacets: null, held: new Map() });
  vi.stubGlobal('fetch', async (url: string) => {
    const { pathname, searchParams } = new URL(url);
    const tile = pathname.split('/').slice(-3).join('/').replace('.mvt', '');
    const years = searchParams.get('year');
    const asked = [searchParams.get('taxonKey') === COMMON_TAXON && 'common', tile, years && `in ${years}`];
    const name = asked.filter(Boolean).join(' ');
    gbif.tilesAsked.push(name);
    await gbif.held.get(Number(searchParams.get('taxonKey')));
    return new Response(gbif.tileStatus === 200 ? name : null, { status: gbif.tileStatus });
  });
}
