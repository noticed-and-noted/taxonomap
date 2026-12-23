/**
 * A decoded grid tile as the page keeps it: numbers in a few flat arrays, handed over from the hex worker without
 * copying, rather than thousands of objects. Hundreds of tiles are kept, and as objects they made the browser stop to
 * collect garbage in the middle of a pan. A cell becomes a GeoJSON hex only when something asks for that cell.
 */
import type { Hex, LngLat } from './occGrid';

/** A tile's cells in flat arrays, as they travel from the worker. */
export interface PackedHexes {
  level: number;
  /** Cell ids in order, joined by ID_SEPARATOR. */
  ids: string;
  totals: Float64Array<ArrayBuffer>;
  /** 1 where the cell's centre is in this tile (see `HexProps.home`). */
  homes: Uint8Array<ArrayBuffer>;
  /** Where each cell's corners start in `corners`, and where the last one's end. */
  starts: Uint32Array<ArrayBuffer>;
  /** Longitude and latitude of each corner in turn; a ring's last point repeats its first. */
  corners: Float64Array<ArrayBuffer>;
}

const ID_SEPARATOR = '|';

/** Packs a tile's hexes. */
export function packHexes(hexes: readonly Hex[], level: number): PackedHexes {
  const starts = new Uint32Array(hexes.length + 1);
  hexes.forEach((hex, index) => (starts[index + 1] = starts[index]! + hex.geometry.coordinates[0]!.length * 2));
  const corners = new Float64Array(starts[hexes.length]!);
  hexes.forEach((hex, index) => {
    hex.geometry.coordinates[0]!.forEach(([lng, lat], corner) => {
      corners[starts[index]! + corner * 2] = lng!;
      corners[starts[index]! + corner * 2 + 1] = lat!;
    });
  });
  return {
    level,
    ids: hexes.map((hex) => hex.properties.id).join(ID_SEPARATOR),
    totals: Float64Array.from(hexes, (hex) => hex.properties.total),
    homes: Uint8Array.from(hexes, (hex) => Number(hex.properties.home)),
    starts,
    corners,
  };
}

/** The buffers to hand over with a packed tile. */
export const packedBuffers = ({ totals, homes, starts, corners }: PackedHexes): ArrayBuffer[] => [
  totals.buffer,
  homes.buffer,
  starts.buffer,
  corners.buffer,
];

/** Web Mercator's y, up to scale: a hex is straight-sided there, not in latitude. */
const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/** A decoded tile's cells. */
export class HexTile {
  readonly #packed: PackedHexes;
  readonly #shares: Float64Array | null;
  #ids: string[] | null = null;
  /** The hexes made so far, by index, so a cell is always the same object. */
  readonly #made = new Map<number, Hex>();

  constructor(packed: PackedHexes, shares: Float64Array | null = null) {
    this.#packed = packed;
    this.#shares = shares;
  }

  /** A tile holding these hexes. */
  static of(hexes: readonly Hex[], level: number): HexTile {
    return new HexTile(packHexes(hexes, level));
  }

  /** How many cells the tile has. */
  get size(): number {
    return this.#packed.totals.length;
  }

  /** The same cells, each with its share of a baseline's records (a cell the baseline lacks counts as all). */
  withSharesOf(baseline: HexTile): HexTile {
    const baselineTotals = new Map(baseline.#idList().map((id, index) => [id, baseline.#packed.totals[index]!]));
    const shares = Float64Array.from(this.#packed.totals, (total, index) => {
      const baselineTotal = baselineTotals.get(this.#idList()[index]!) ?? total;
      return baselineTotal > 0 ? Math.min(1, total / baselineTotal) : 1;
    });
    return new HexTile(this.#packed, shares);
  }

  /** The records of each cell whose centre is in the tile. */
  homeTotals(): number[] {
    return [...this.#packed.totals].filter((_total, index) => this.#packed.homes[index]);
  }

  /** The centre of each cell whose centre is in the tile: the mean of its corners. */
  homeCentres(): LngLat[] {
    const centres: LngLat[] = [];
    for (let index = 0; index < this.size; index++) if (this.#packed.homes[index]) centres.push(this.#centre(index));
    return centres;
  }

  /** Every cell as a hex. */
  hexes(): Hex[] {
    return Array.from({ length: this.size }, (_unused, index) => this.#hexAt(index));
  }

  /** The cell a point is in, if any. */
  cellAt([lng, lat]: LngLat): Hex | undefined {
    for (let index = 0; index < this.size; index++) {
      // Cells by the antimeridian keep their corners unwrapped (past ±180).
      if ([lng, lng + 360, lng - 360].some((shifted) => this.#holds(index, shifted, lat))) return this.#hexAt(index);
    }
    return undefined;
  }

  /** The cell with an id, if its centre is in the tile. */
  homeCell(id: string): Hex | undefined {
    const index = this.#idList().indexOf(id);
    return index >= 0 && this.#packed.homes[index] ? this.#hexAt(index) : undefined;
  }

  #idList(): string[] {
    this.#ids ??= this.size ? this.#packed.ids.split(ID_SEPARATOR) : [];
    return this.#ids;
  }

  #centre(index: number): LngLat {
    const { starts, corners } = this.#packed;
    // The ring's last point repeats its first.
    const end = starts[index + 1]! - 2;
    let [lng, lat] = [0, 0];
    for (let at = starts[index]!; at < end; at += 2) {
      lng += corners[at]!;
      lat += corners[at + 1]!;
    }
    const count = (end - starts[index]!) / 2;
    return [lng / count, lat / count];
  }

  /** Whether a point is in a cell: crossings of its sides, tested only once the point is in its box. */
  #holds(index: number, lng: number, lat: number): boolean {
    const { starts, corners } = this.#packed;
    let [west, east, south, north] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let at = starts[index]!; at < starts[index + 1]!; at += 2) {
      west = Math.min(west, corners[at]!);
      east = Math.max(east, corners[at]!);
      south = Math.min(south, corners[at + 1]!);
      north = Math.max(north, corners[at + 1]!);
    }
    if (lng < west || lng > east || lat < south || lat > north) return false;
    return this.#isInside(index, lng, mercatorY(lat));
  }

  #isInside(index: number, lng: number, pointY: number): boolean {
    const { starts, corners } = this.#packed;
    let isInside = false;
    for (let at = starts[index]! + 2; at < starts[index + 1]!; at += 2) {
      const [fromLng, fromY] = [corners[at - 2]!, mercatorY(corners[at - 1]!)];
      const [toLng, toY] = [corners[at]!, mercatorY(corners[at + 1]!)];
      if (fromY > pointY === toY > pointY) continue;
      if (lng < ((fromLng - toLng) * (pointY - toY)) / (fromY - toY) + toLng) isInside = !isInside;
    }
    return isInside;
  }

  #hexAt(index: number): Hex {
    const made = this.#made.get(index);
    if (made) return made;
    const { level, totals, homes, starts, corners } = this.#packed;
    const ring: LngLat[] = [];
    for (let at = starts[index]!; at < starts[index + 1]!; at += 2) ring.push([corners[at]!, corners[at + 1]!]);
    const hex: Hex = {
      type: 'Feature',
      properties: {
        id: this.#idList()[index]!,
        level,
        total: totals[index]!,
        home: homes[index] === 1,
        ...(this.#shares && { share: this.#shares[index]! }),
      },
      geometry: { type: 'Polygon', coordinates: [ring] },
    };
    this.#made.set(index, hex);
    return hex;
  }
}
