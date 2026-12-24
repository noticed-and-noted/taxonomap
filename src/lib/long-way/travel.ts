/** Getting from cell to cell: the day's wind, what a trip costs, and which cells are within reach. */
import { monthOn } from './calendar';
import { cellsWithin, cellAt, grid } from './grid';
import { chance } from './random';
import type { Game, Journey, Weather, World } from './types';
import { dot, eastNorth, toVector, type Vector } from './vectors';

/** How far a turn's wind strays from the month's average, in metres a second. */
const GUST = 4.5;
/** How quickly the day's wind changes from place to place. */
const GUST_SPREAD = 5;
const EASIEST_STEP = 0.5;
const HARDEST_STEP = 1.75;
/** Land in a cell (of 9) above which a swimmer can't pass. */
const MOSTLY_LAND = 6;
/** Extra energy for each degree outside what a traveller copes with. */
const COST_PER_DEGREE = 0.45;
const MOST_EXPOSURE = 9;
const RESTING_COST = 2;
/** What the gift of stamina makes of each step's cost. */
const STAMINA = 0.88;

/** A way to a cell within reach. */
export interface Trip {
  cell: number;
  /** Energy to get there, arrival included. */
  cost: number;
  /** Cells passed through, ending at the cell; empty for staying put. */
  steps: number[];
}

/** The weather at a place this turn: the month's average with a turn of its own, the same for everyone on the seed. */
export function weatherAt(
  game: Pick<Game, 'seed' | 'turn' | 'day'>,
  journey: Journey,
  world: World,
  cell: number,
): Weather {
  const { lng, lat, centre } = grid()[cell]!;
  const average = world.climate(monthOn(journey, game.day), lng, lat);
  const phase = (part: string) => chance(game.seed, game.turn, 'wind', part) * 2 * Math.PI;
  const wave = (part: string, direction: Vector) => Math.sin(dot(centre, direction) * GUST_SPREAD + phase(part));
  return {
    east: average.east + GUST * wave('east', [0.6, 0.5, 0.62]),
    north: average.north + GUST * wave('north', [-0.5, 0.7, 0.5]),
    celsius: average.celsius,
  };
}

/** The wind's speed, in metres a second. */
export const windSpeed = ({ east, north }: Weather): number => Math.hypot(east, north);

/** How much of the wind helps on the way from one cell to the next, in metres a second; negative in a headwind. */
export function tailwind(weather: Weather, from: number, to: number): number {
  const [start, end] = [grid()[from]!.centre, grid()[to]!.centre];
  const { east, north } = eastNorth(start);
  const [heading, climb] = [dot(end, east), dot(end, north)];
  return (weather.east * heading + weather.north * climb) / Math.hypot(heading, climb);
}

/** Whether a cell can be entered at all: whales and turtles keep to open water. */
export function isOpen(journey: Journey, world: World, cell: number, month: number): boolean {
  if (journey.medium === 'air') return true;
  const isFrozen = ((world.ice.get(cell) ?? 0) & (1 << (month - 1))) !== 0;
  return world.land[cell]! <= MOSTLY_LAND && !isFrozen;
}

/** What it costs to spend a turn somewhere: the cold or heat, and open sea for those who can't rest on it. */
export function exposure(journey: Journey, world: World, cell: number, weather: Weather): number {
  const [coldest, hottest] = journey.comfort;
  const degrees = Math.max(0, coldest - weather.celsius, weather.celsius - hottest);
  const isAtSea = world.land[cell] === 0;
  return Math.min(MOST_EXPOSURE, degrees * COST_PER_DEGREE) + (isAtSea ? journey.seaPenalty : 0);
}

/** Energy to cross into the next cell. */
function stepCost(journey: Journey, weather: Weather, from: number, to: number, lift: number): number {
  if (journey.windPower === 0) return journey.moveCost * lift;
  const share = 1 - tailwind(weather, from, to) / journey.windPower;
  return journey.moveCost * lift * Math.max(EASIEST_STEP, Math.min(HARDEST_STEP, share));
}

/** A lookup that works each cell's weather out once. */
function weatherLookup(game: Game, journey: Journey, world: World): (cell: number) => Weather {
  const known = new Map<number, Weather>();
  return (cell) => {
    const weather = known.get(cell) ?? weatherAt(game, journey, world, cell);
    known.set(cell, weather);
    return weather;
  };
}

/** Every cell the traveller can be in by the end of the turn, by the cheapest way there; staying put comes first. */
export function tripsFrom(game: Game, journey: Journey, world: World): Map<number, Trip> {
  const month = monthOn(journey, game.day);
  const lift = game.gift === 'wings' ? STAMINA : 1;
  const weatherOf = weatherLookup(game, journey, world);
  const onwards = ({ cell: from, cost, steps }: Trip): Trip[] => {
    const open = grid()[from]!.neighbours.filter((cell) => isOpen(journey, world, cell, month));
    return open.map((cell) => ({
      cell,
      cost: cost + stepCost(journey, weatherOf(from), from, cell, lift),
      steps: [...steps, cell],
    }));
  };
  let edge: Trip[] = [{ cell: game.cell, cost: 0, steps: [] }];
  const best = new Map(edge.map((trip) => [trip.cell, trip]));
  for (let step = 0; step < journey.reach; step++) {
    for (const trip of edge.flatMap(onwards)) {
      if (trip.cost < (best.get(trip.cell)?.cost ?? Infinity)) best.set(trip.cell, trip);
    }
    edge = [...best.values()].filter((trip) => trip.steps.length === step + 1);
  }
  const total = ({ cell, cost, steps }: Trip) =>
    (steps.length ? cost : RESTING_COST) + exposure(journey, world, cell, weatherOf(cell));
  return new Map([...best.values()].map((trip) => [trip.cell, { ...trip, cost: total(trip) }]));
}

/** The cells that count as getting there. */
export function goalCells(journey: Journey): Set<number> {
  return cellsWithin(cellAt(toVector(journey.to.lng, journey.to.lat)).index, journey.arrivalSteps);
}

/** The cell a journey starts in. */
export const startCell = (journey: Journey): number => cellAt(toVector(journey.from.lng, journey.from.lat)).index;
