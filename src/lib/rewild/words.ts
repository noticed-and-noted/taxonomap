/** What the page says about how a species is doing, and whether the valley is ready for one. */
import { capitalise } from '~/lib/format';
import { fedOf, fitOf, type Standing, type Year } from './ecology';
import { isPlant } from './kinds';
import type { Kind, Land, Species } from './types';

/** Kinds spoken of in the mass: "heather is", not "heathers are". */
const MASS_KINDS: ReadonlySet<Kind> = new Set(['grass', 'flower', 'shrub']);
const SAME_IN_PLURAL =
  /(?:deer|elk|bison|lynx|trout|barbel|catfish|impala|buffalo|boar|pronghorn|waterbuck|guineafowl|partridge|capercaillie|osprey)$/i;
/** Names that start with a place or a person keep their capital in a sentence. */
const PROPER =
  /^(?:African|American|Bebb|Bonelli|Clark|Eurasian|European|Hunt|Iberian|Idaho|Nile|North|Portuguese|Pyrenean|Scots|Scottish|Uinta)/;

function pluralOf(english: string): string {
  if (SAME_IN_PLURAL.test(english)) return english;
  if (english.endsWith('wolf')) return english.replace(/f$/, 'ves');
  return /(?:sh|ch|x|s)$/.test(english) ? `${english}es` : `${english}s`;
}

/** A species as it reads inside a sentence, as many: "grey wolves", "American bison", "heather". */
export function inWords({ english, kind }: Species): string {
  const name = PROPER.test(english) ? english : english.charAt(0).toLowerCase() + english.slice(1);
  return MASS_KINDS.has(kind) ? name : pluralOf(name);
}

/** The same at the start of a sentence. */
export const asSubject = (species: Species): string => capitalise(inWords(species));

/** What is said when a species becomes common. */
export const thrivingNews = (species: Species): string =>
  `${asSubject(species)} ${MASS_KINDS.has(species.kind) ? 'is' : 'are'} common again.`;

/** Each standing in a few words. */
export const STANDING_WORDS: Readonly<Record<Standing, string>> = {
  thriving: 'Thriving',
  growing: 'Spreading',
  steady: 'Holding on',
  hungry: 'Going hungry',
  eaten: 'Being eaten away',
  soil: 'Soil too poor',
  water: 'Too dry for it',
  shade: 'Too little shelter',
  gone: 'Not here',
};

const TROUBLE: ReadonlySet<Standing> = new Set(['hungry', 'eaten', 'soil', 'water', 'shade']);

/** Whether a standing means the species is losing ground. */
export const isInTrouble = (standing: Standing): boolean => TROUBLE.has(standing);

const LACKS: Readonly<Record<keyof Land, string>> = {
  soil: 'Needs better soil',
  water: 'Needs more water',
  shade: 'Needs more trees',
};

const READY_FIT = 0.7;

/** Whether the valley could keep a species now, and if not, what it lacks first. */
export function readinessOf(species: Species, { numbers, land }: Year): { isReady: boolean; words: string } {
  const { fit, limit } = fitOf(species, land);
  if (fit < READY_FIT) return { isReady: false, words: LACKS[limit] };
  if (!isPlant(species.kind) && fedOf(species, numbers) < READY_FIT)
    return { isReady: false, words: 'Needs more to eat' };
  return { isReady: true, words: 'Ready to come back' };
}
