/** What an invader can evolve, in three lines of four; each step needs the one before. */
import type { Game, TraitId } from './types';

export interface Trait {
  id: TraitId;
  name: string;
  /** What it does, in the player's terms. */
  effect: string;
  cost: number;
}

export interface TraitLine {
  name: string;
  traits: readonly Trait[];
}

export const TRAIT_LINES: readonly TraitLine[] = [
  {
    name: 'Spread',
    traits: [
      { id: 'litters', name: 'Bigger broods', effect: 'New colonies fill up 40% faster', cost: 7 },
      { id: 'restless', name: 'Restless young', effect: 'Reaches neighbouring land 35% more often', cost: 15 },
      { id: 'leaps', name: 'Long jumps', effect: 'Colonies turn up two cells away', cost: 26 },
      { id: 'anywhere', name: 'Anything will do', effect: 'Poor land is good enough', cost: 42 },
    ],
  },
  {
    name: 'Voyages',
    traits: [
      { id: 'stowaway', name: 'Sea legs', effect: 'More stowaways live through the voyage', cost: 5 },
      { id: 'crate', name: 'A second crate', effect: 'Board two ships a turn', cost: 13 },
      { id: 'unseen', name: 'Hard to spot', effect: 'Inspectors miss it twice as often', cost: 24 },
      { id: 'cargo', name: 'A third crate', effect: 'Board three ships a turn', cost: 38 },
    ],
  },
  {
    name: 'Survival',
    traits: [
      { id: 'hardy', name: 'Thick skin', effect: 'Lives somewhat colder, hotter and drier', cost: 10 },
      { id: 'night', name: 'Night shift', effect: 'Countries notice it 35% more slowly', cost: 15 },
      { id: 'resistant', name: 'Resistance', effect: 'Control kills 40% less', cost: 26 },
      {
        id: 'survivors',
        name: 'Back from the few',
        effect: 'Colonies found twice as strong, and enemies eat less',
        cost: 42,
      },
    ],
  },
];

const ALL_TRAITS = TRAIT_LINES.flatMap((line) => line.traits);

/** A trait by its id. */
export const traitOf = (id: TraitId): Trait => ALL_TRAITS.find((trait) => trait.id === id)!;

/** The next step of a line, or undefined once it has them all. */
export const nextIn = (line: TraitLine, owned: readonly TraitId[]): Trait | undefined =>
  line.traits.find((trait) => !owned.includes(trait.id));

/** The game after evolving a trait, or unchanged if it can't be had yet. */
export function evolve(game: Game, id: TraitId): Game {
  const trait = traitOf(id);
  const isNext = TRAIT_LINES.some((line) => nextIn(line, game.traits)?.id === id);
  if (!isNext || trait.cost > game.points || game.ending) return game;
  return { ...game, points: game.points - trait.cost, traits: [...game.traits, id] };
}
