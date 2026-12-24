/** What happens to the valley that nobody planned: weather, neighbours and luck. */
import { chance, weighted } from './random';
import type { Kind, Land, Species, ValleyId } from './types';

/** What an event, or a choice made in one, does. */
export interface Effect {
  /** What each kind's numbers are multiplied by. */
  kinds?: Partial<Record<Kind, number>>;
  /** What the numbers of the species it is about are multiplied by. */
  subject?: number;
  land?: Partial<Land>;
  money?: number;
  /** How it went, as a sentence; {name} is the species it is about. */
  told: string;
}

export interface Choice extends Effect {
  label: string;
}

/** What is known when an event is picked. */
export interface Scene {
  valley: ValleyId;
  hasWinter: boolean;
  cast: readonly Species[];
  numbers: readonly number[];
  land: Land;
}

interface EventRule {
  id: string;
  title: string;
  weight: number;
  /** The place in the cast of the species it is about, -1 for none, or null when it can't happen. */
  about: (scene: Scene) => number | null;
  /** One effect just happens; several are a choice. */
  effects: readonly [Effect] | readonly [Choice, Choice];
}

/** An event, with the species it is about. */
export interface Happening {
  rule: EventRule;
  subject: Species | null;
  place: number;
}

const FIRST_YEAR = 4;
const YEARLY_CHANCE = 0.34;
const COMMON_ENOUGH = 0.3;
const DRY = 0.45;

/** The most common species of some kinds, or null if none has many. */
function commonest({ cast, numbers }: Scene, kinds: readonly Kind[], least = COMMON_ENOUGH): number | null {
  const places = cast.flatMap(({ kind }, place) => (kinds.includes(kind) && numbers[place]! >= least ? [place] : []));
  return places.length ? places.reduce((top, place) => (numbers[place]! > numbers[top]! ? place : top)) : null;
}

const total = ({ cast, numbers }: Scene, kind: Kind) =>
  cast.reduce((sum, species, place) => sum + (species.kind === kind ? numbers[place]! : 0), 0);

const always = () => -1;

export const EVENTS: readonly EventRule[] = [
  {
    id: 'drought',
    title: 'A dry year',
    weight: 3,
    about: (scene) => (scene.land.water < DRY ? -1 : null),
    effects: [
      {
        kinds: { grass: 0.7, flower: 0.7, tree: 0.9, fish: 0.5 },
        land: { water: -0.15 },
        told: 'The rains failed. Grass browned and the river shrank to pools.',
      },
    ],
  },
  {
    id: 'held-water',
    title: 'A dry year, but not here',
    weight: 1.5,
    about: (scene) => (scene.land.water >= DRY ? -1 : null),
    effects: [
      {
        kinds: { grass: 0.95 },
        told: 'The rains failed everywhere else. Your valley held its water, and hardly noticed.',
      },
    ],
  },
  {
    id: 'winter',
    title: 'A hard winter',
    weight: 3,
    about: ({ hasWinter }) => (hasWinter ? -1 : null),
    effects: [
      {
        kinds: { grazer: 0.7, small: 0.8 },
        told: 'Snow lay until May. The weakest deer and small animals didn’t see spring.',
      },
    ],
  },
  {
    id: 'fire',
    title: 'Fire',
    weight: 2.5,
    about: (scene) => (total(scene, 'grass') + total(scene, 'shrub') > 1 && scene.land.water < DRY ? -1 : null),
    effects: [
      {
        kinds: { grass: 0.4, flower: 0.6, shrub: 0.5, tree: 0.7, small: 0.8 },
        land: { soil: 0.04 },
        told: 'Lightning lit the long dry grass, and the valley burned for three days.',
      },
    ],
  },
  {
    id: 'flood',
    title: 'Flood',
    weight: 1.5,
    about: (scene) => (total(scene, 'tree') < 1 ? -1 : null),
    effects: [
      {
        kinds: { fish: 0.7, insect: 0.8 },
        land: { soil: -0.06, water: 0.1 },
        told: 'With too few trees to hold the banks, the river took a slice of the soil with it.',
      },
    ],
  },
  {
    id: 'sickness',
    title: 'Sickness in the herd',
    weight: 2,
    about: (scene) => commonest(scene, ['grazer'], 0.6),
    effects: [
      { subject: 0.5, told: 'So many {name}, so close together. Disease went through them and halved their numbers.' },
    ],
  },
  {
    id: 'good-year',
    title: 'A good year',
    weight: 2,
    about: always,
    effects: [
      {
        kinds: { grass: 1.2, flower: 1.3, shrub: 1.2, tree: 1.1 },
        told: 'Rain came gently and on time. Everything green shot up.',
      },
    ],
  },
  {
    id: 'donor',
    title: 'A letter',
    weight: 1.5,
    about: (scene) => commonest(scene, ['flower', 'insect', 'small', 'hunter', 'apex']),
    effects: [{ money: 14, told: 'A stranger saw {name} here and sent a cheque.' }],
  },
  {
    id: 'livestock',
    title: 'Dead livestock',
    weight: 3,
    about: (scene) => {
      const place = commonest(scene, ['apex'], 0.2);
      return place !== null && scene.cast[place]!.gait === 'walks' ? place : null;
    },
    effects: [
      { label: 'Pay for the losses', money: -12, told: 'You paid the farmer, who agreed to put up better fences.' },
      { label: 'Let them shoot some', subject: 0.45, told: 'The guns were out for a week. Few {name} were left.' },
    ],
  },
  {
    id: 'poachers',
    title: 'Snares in the grass',
    weight: 2.5,
    about: (scene) => commonest(scene, ['grazer', 'hunter', 'apex']),
    effects: [
      { label: 'Hire rangers', money: -10, told: 'The rangers pulled up every snare, and the poachers moved on.' },
      { label: 'Hope they leave', subject: 0.55, told: 'They didn’t leave. The snares took nearly half the {name}.' },
    ],
  },
  {
    id: 'cattle',
    title: 'A neighbour’s cattle',
    weight: 2,
    about: always,
    effects: [
      {
        label: 'Rent them the grass',
        money: 16,
        kinds: { grass: 0.6, flower: 0.6, tree: 0.85 },
        told: 'The cattle paid their way, and ate the valley to the roots.',
      },
      { label: 'Say no', told: 'The neighbour shrugged and went elsewhere.' },
    ],
  },
  {
    id: 'film',
    title: 'A film crew',
    weight: 2,
    about: (scene) => commonest(scene, ['hunter', 'apex']),
    effects: [
      {
        label: 'Let them in',
        money: 18,
        subject: 0.7,
        told: 'The film was a hit. The {name} were scared off and lost their young.',
      },
      { label: 'Keep them out', told: 'The {name} raised their young in peace.' },
    ],
  },
  {
    id: 'loggers',
    title: 'An offer for the timber',
    weight: 2,
    about: (scene) => commonest(scene, ['tree'], 0.4),
    effects: [
      { label: 'Sell some', money: 20, subject: 0.5, told: 'Half the {name} went down the valley on lorries.' },
      { label: 'Keep every tree', told: 'The trees stayed where they were.' },
    ],
  },
];

/** What happens this year, if anything does. */
export function happeningIn(scene: Scene, seed: number, year: number): Happening | null {
  if (year < FIRST_YEAR || chance(seed, year, 'whether') >= YEARLY_CHANCE) return null;
  const possible = EVENTS.flatMap((rule) => {
    const place = rule.about(scene);
    return place === null ? [] : [{ rule, place, weight: rule.weight }];
  });
  const { rule, place } = weighted(possible, chance(seed, year, 'which'))!;
  return { rule, place, subject: scene.cast[place] ?? null };
}
