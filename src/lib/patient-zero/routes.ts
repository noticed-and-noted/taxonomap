/** The ways ships go: over sea cells where they can, close to the coast where they must. */
import { cellDistanceKm, grid } from '~/lib/long-way/grid';
import type { World } from './types';

/** What crossing a cell costs, by how much of it is land, from 0 to 9. All land can't be crossed. */
const COST_BY_LAND = [1, 1, 2, 2, 3, 4, 6, 9, 14, Infinity];
/** Pack ice keeps ships out of the high Arctic and the Antarctic. */
const ICE_LAT = 72;
const ICE_COST = 12;

const costOf = (world: World, cell: number, ports: ReadonlySet<number>) =>
  (ports.has(cell) ? 1 : COST_BY_LAND[world.land[cell]!]!) + (Math.abs(grid()[cell]!.lat) > ICE_LAT ? ICE_COST : 0);

/** For each cell, the one before it on the cheapest way from the start. */
function waysFrom(world: World, start: number): Int32Array {
  const ports = new Set(world.ports.map((port) => world.places[port.place]!.cell));
  const before = new Int32Array(grid().length).fill(-1);
  const costs = new Float64Array(grid().length).fill(Infinity);
  // Cells to look at, by cost so far: costs are small whole numbers, so a list for each does for a queue.
  const waiting: number[][] = [[start]];
  costs[start] = 0;

  // What a cell costs doesn't depend on where a ship comes from, so the first way found to it is the cheapest.
  const lookAround = (cell: number, cost: number) => {
    for (const next of grid()[cell]!.neighbours) {
      const total = cost + costOf(world, next, ports);
      if (total >= costs[next]!) continue;
      costs[next] = total;
      before[next] = cell;
      (waiting[total] ??= []).push(next);
    }
  };

  for (let cost = 0; cost < waiting.length; cost++) {
    for (const cell of waiting[cost] ?? []) lookAround(cell, cost);
  }
  return before;
}

const known = new WeakMap<World, Map<number, Int32Array>>();

/** The cells a ship passes between two others, both included. */
export function seaRoute(world: World, from: number, to: number): number[] {
  const kept = known.get(world) ?? new Map<number, Int32Array>();
  known.set(world, kept);
  const before = kept.get(from) ?? waysFrom(world, from);
  kept.set(from, before);
  const route = [to];
  while (route[0] !== from) {
    const last = before[route[0]!]!;
    if (last < 0) throw new Error(`No way by sea from cell ${from} to ${to}`);
    route.unshift(last);
  }
  return route;
}

/** How long a route is. */
export const routeKm = (route: readonly number[]): number =>
  route.reduce((sum, cell, index) => sum + (index ? cellDistanceKm(route[index - 1]!, cell) : 0), 0);
