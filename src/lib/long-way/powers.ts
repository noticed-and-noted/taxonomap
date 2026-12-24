/** What a traveller is good at: the gift it sets off with and the lessons it learns on the way, as numbers. */
import { shuffled } from './random';
import type { Game, GiftId, Journey, LessonId } from './types';

/** What the rules read. Shares multiply and the rest add. */
export interface Powers {
  /** Share of each step's cost, of the extra a headwind adds, and of what cold and heat cost. */
  step: number;
  headwind: number;
  exposure: number;
  /** Added to the chance of a catch, and of an escape. */
  catching: number;
  escape: number;
  /** Share of the notice each meal draws, of the tiredness of pushing on, and of what a rest takes off. */
  notice: number;
  pushing: number;
  resting: number;
  /** Energy above which it is heavy. */
  heavyFrom: number;
  /** Share of the usual odds for food recorded here in other months only. */
  offSeason: number;
  /** Share of a catch it keeps in company, and extra things its company waits for. */
  share: number;
  patience: number;
}

const PLAIN: Powers = {
  step: 1,
  headwind: 1,
  exposure: 1,
  catching: 0,
  escape: 0,
  notice: 1,
  pushing: 1,
  resting: 1,
  heavyFrom: 70,
  offSeason: 0.65,
  share: 0.85,
  patience: 0,
};

/** A gift or a lesson, with what it changes. */
export interface Skill<Id> {
  id: Id;
  name: string;
  note: string;
  powers: Partial<Powers>;
}

export const GIFTS: readonly Skill<GiftId>[] = [
  { id: 'wings', name: 'Stamina', note: 'Travel costs 12% less', powers: { step: 0.88 } },
  { id: 'eyes', name: 'Sharp eyes', note: 'Better odds of a meal', powers: { catching: 0.12 } },
  { id: 'luck', name: 'Quick wits', note: 'Better odds of an escape', powers: { escape: 0.12 } },
];

export const LESSONS: readonly Skill<LessonId>[] = [
  { id: 'gliding', name: 'Read the wind', note: 'Headwinds cost half as much extra', powers: { headwind: 0.5 } },
  { id: 'reserves', name: 'Carry it well', note: 'Not heavy until 85 energy', powers: { heavyFrom: 85 } },
  { id: 'second-wind', name: 'Second wind', note: 'Pushing on tires you half as much', powers: { pushing: 0.5 } },
  { id: 'deep-sleep', name: 'Sleep anywhere', note: 'Rest does half as much good again', powers: { resting: 1.5 } },
  { id: 'soft-approach', name: 'Soft approach', note: 'Feeding draws half the notice', powers: { notice: 0.5 } },
  {
    id: 'strong-stomach',
    name: 'Eat anything',
    note: 'Food from other months is as easy to find',
    powers: { offSeason: 1 },
  },
  { id: 'thick-skin', name: 'Thick skin', note: 'Cold and heat cost half as much', powers: { exposure: 0.5 } },
  { id: 'slippery', name: 'Slippery', note: 'Escapes are 12% likelier', powers: { escape: 0.12 } },
  {
    id: 'good-company',
    name: 'Good company',
    note: 'Others wait longer for you, and leave you your share',
    powers: { share: 1, patience: 2 },
  },
];

const OFFERED = 3;

/** The lesson with this id. */
export const lessonOf = (id: LessonId): Skill<LessonId> => LESSONS.find((lesson) => lesson.id === id)!;

/** Everything a traveller is good at, put together. */
export function powersOf({ gift, lessons }: Pick<Game, 'gift' | 'lessons'>): Powers {
  const { escape, ...own } = GIFTS.find((skill) => skill.id === gift)!.powers;
  const learnt = lessons.map((id) => lessonOf(id).powers);
  const escapes = [{ escape }, ...learnt].reduce((sum, powers) => sum + (powers.escape ?? 0), 0);
  return Object.assign({}, PLAIN, own, ...learnt, { escape: escapes }) as Powers;
}

/** Three lessons to choose from, none learnt already and none of no use to this animal. */
export function lessonOffers(game: Game, journey: Journey): LessonId[] {
  const isUseful = (id: LessonId) =>
    !game.lessons.includes(id) &&
    (id !== 'gliding' || journey.windPower > 0) &&
    (id !== 'good-company' || journey.company !== null);
  const useful = LESSONS.map(({ id }) => id).filter(isUseful);
  return shuffled(useful, game.seed, 'lesson', game.lessons.length).slice(0, OFFERED);
}
