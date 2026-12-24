/** Which ships are in port, and what a stowaway's chances on each are. */
import { chance as roll } from '~/lib/long-way/random';
import { yearOf } from './calendar';
import { fits } from './habitat';
import { noticeLevel, portWatch } from './response';
import { routeKm, seaRoute } from './routes';
import { countryName } from './territory';
import type { Game, Landing, PortPlace, Ship, Table } from './types';

/** A colony this full has some to spare for a ship. */
const LEAST_CROWD = 0.25;
/** Ships at sea in 1900, and the years more were added: containers from 1956, then the boom in trade. */
const FIRST_SHIPS = 4;
const MORE_SHIPS_YEARS = [1956, 1985];
/** The distance an invader's `voyage` strength is given for. */
const VOYAGE_KM = 8000;
/** Voyages in 1900 were this much harder than the strength says, and by the 2020s this much easier. */
const SLOW_SHIPS = 1.2;
const FAST_SHIPS = 0.5;
const ERA_YEARS = 126;
const SEA_LEGS = 0.4;
/** How far a stowaway gets in just survivable country, against a perfect one. */
const POOR_LANDING = 0.35;
const FIRST_COLONY = 0.18;
const STRONG_COLONY = 0.36;
/** A stowaway nobody planned has this much of the usual chance. */
const STRAY_SHARE = 0.4;
/** Further than this counts as a long voyage. */
const LONG_VOYAGE_KM = 7000;

const progressOf = (year: number) => Math.min(1, (year - 1900) / ERA_YEARS);

function survival(game: Game, { invader }: Table, km: number): number {
  const slowness = SLOW_SHIPS + (FAST_SHIPS - SLOW_SHIPS) * progressOf(yearOf(game.turn));
  const voyage = game.traits.includes('stowaway') ? invader.voyage + (1 - invader.voyage) * SEA_LEGS : invader.voyage;
  return voyage ** ((km / VOYAGE_KM) * slowness);
}

/** The ship between two ports as it would be this turn. */
export function shipBetween(game: Game, table: Table, from: PortPlace, to: PortPlace): Ship {
  const { places } = table.world;
  const km = routeKm(seaRoute(table.world, places[from.place]!.cell, places[to.place]!.cell));
  const fit = fits(table, game.traits)[to.place]!;
  const settles = fit > 0 ? POOR_LANDING + (1 - POOR_LANDING) * fit : 0;
  const survives = survival(game, table, km);
  const slips = 1 - portWatch(game, table, to.country);
  const [weakest] = (
    [
      ['climate', settles],
      ['voyage', survives],
      ['inspection', slips],
    ] as const
  ).toSorted((left, right) => left[1] - right[1]);
  return { id: `${from.id}>${to.id}`, from, to, km, chance: survives * slips * settles, risk: weakest![0] };
}

const isHeld = (game: Game, port: PortPlace) => game.population[port.place]! > 0;

/** Every way out this turn, the likeliest sailings first: busy ports, not too far, somewhere it isn't yet. */
function sailings(game: Game, table: Table): { from: PortPlace; to: PortPlace }[] {
  const homes = table.world.ports.filter((port) => game.population[port.place]! >= LEAST_CROWD);
  const targets = table.world.ports.filter((port) => !isHeld(game, port) && fits(table, game.traits)[port.place]! > 0);
  return targets
    .map((to) => {
      const from = homes.toSorted(
        (left, right) =>
          roll(game.seed, game.turn, 'from', left.id, to.id) / left.traffic -
          roll(game.seed, game.turn, 'from', right.id, to.id) / right.traffic,
      )[0];
      return { from, to, order: roll(game.seed, game.turn, 'ship', to.id) / to.traffic };
    })
    .toSorted((left, right) => left.order - right.order)
    .flatMap(({ from, to }) => (from ? [{ from, to }] : []));
}

/** The ships a stowaway could board this turn, best chance first. */
export function shipsInPort(game: Game, table: Table): Ship[] {
  if (game.ending) return [];
  const count = FIRST_SHIPS + MORE_SHIPS_YEARS.filter((year) => yearOf(game.turn) >= year).length;
  return sailings(game, table)
    .slice(0, count)
    .map(({ from, to }) => shipBetween(game, table, from, to))
    .toSorted((left, right) => right.chance - left.chance);
}

/** How many ships it can board in a turn. */
export const crates = (game: Game): number =>
  1 + Number(game.traits.includes('crate')) + Number(game.traits.includes('cargo'));

/** How full a colony founded by ship starts. */
export const colonySize = (game: Game): number => (game.traits.includes('survivors') ? STRONG_COLONY : FIRST_COLONY);

/** How a voyage ends. */
function sail(game: Game, ship: Ship, isStray: boolean): Landing {
  const luck = roll(game.seed, game.turn, 'voyage', ship.id);
  const landed = luck < ship.chance * (isStray ? STRAY_SHARE : 1);
  const lost = ship.risk === 'inspection' ? 'caught' : 'lost';
  return { from: ship.from.id, to: ship.to.id, outcome: landed ? 'landed' : lost, isStray };
}

/** Sends the ships boarded on their way, and one the player didn't board, which may carry a stray. */
export function sailAll(game: Game, table: Table, aboard: readonly string[]): Landing[] {
  const ships = shipsInPort(game, table);
  const boarded = ships.filter((ship) => aboard.includes(ship.id)).slice(0, crates(game));
  const stray = ships.filter((ship) => !boarded.includes(ship)).map((ship) => sail(game, ship, true));
  // A stray that doesn't make it was never heard of.
  return [...boarded.map((ship) => sail(game, ship, false)), ...stray.filter(({ outcome }) => outcome === 'landed')];
}

/** What stands in a ship's way, in words. */
export function riskText(ship: Ship, game: Game): string {
  if (ship.risk === 'climate') return 'The climate there is hard on you';
  if (ship.risk === 'voyage') return ship.km > LONG_VOYAGE_KM ? 'A long voyage' : 'Some won’t live through the voyage';
  return noticeLevel(game, ship.to.country) === 'calm'
    ? 'Ports everywhere are being searched'
    : `${countryName(ship.to.country).replace(/^the/, 'The')} is searching ships`;
}
