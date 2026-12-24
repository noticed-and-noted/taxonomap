/** What a run is worth: what lives there at the end, what still does 50 years on, and the land itself. */
import type { Year } from './ecology';
import { livingIn, YEARS_ALONE, yearsAlone, type Game, type Table } from './game';
import { LAND } from './types';

const POINTS_PER_SPECIES = 100;
const POINTS_PER_LASTING = 100;
const POINTS_PER_TOP_HUNTER = 150;
const POINTS_FOR_LAND = 200;

export interface ScoreLine {
  label: string;
  points: number;
}

export interface Legacy {
  /** The years after the keeper left. */
  alone: readonly Year[];
  living: number;
  /** Of those living at the end, how many still do 50 years on. */
  lasting: number;
  lines: readonly ScoreLine[];
  score: number;
  verdict: string;
}

/** Verdicts by the least share of all the valley's species that lasts. */
const VERDICTS: readonly [least: number, verdict: string][] = [
  [0.88, 'Wild for good'],
  [0.68, 'Thriving'],
  [0.4, 'On the mend'],
  [0.12, 'Hanging on'],
  [0, 'Still dust'],
];

/** Looks 50 years past the end of a run, and scores it. */
export function legacyOf(game: Game, table: Table): Legacy {
  const alone = yearsAlone(game, table);
  const last = alone[YEARS_ALONE - 1]!;
  const [living, lasting] = [livingIn(game.now), livingIn(last)];
  const hunters = table.cast.filter(({ kind }, place) => kind === 'apex' && last.numbers[place]! > 0).length;
  const land = LAND.reduce((sum, part) => sum + last.land[part], 0);
  const lines = [
    { label: `${living} species living in year 50`, points: living * POINTS_PER_SPECIES },
    { label: `${lasting} still there in year 100`, points: lasting * POINTS_PER_LASTING },
    { label: `${hunters} top hunters among them`, points: hunters * POINTS_PER_TOP_HUNTER },
    { label: 'Soil, water and shade in year 100', points: Math.round(land * POINTS_FOR_LAND) },
  ];
  return {
    ...{ alone, living, lasting, lines },
    score: lines.reduce((sum, { points }) => sum + points, 0),
    verdict: VERDICTS.find(([least]) => lasting / table.cast.length >= least)![1],
  };
}
