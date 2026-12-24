/** Meetings with the species that hunt the traveller or rob it, while it is feeding. */
import { escapeShape } from './condition';
import type { Game, Happening, Journey, Outcome, Species, StopOption } from './types';

const DODGE_CHANCE = 0.66;
/** What each step of a hunter's trouble (1 to 3) takes off the chance of dodging it. */
const DODGE_PER_TROUBLE = 0.05;
const HIDE_CHANCE = 0.82;
const HOLD_CHANCE = 0.5;

const WORST = 0.1;
const BEST = 0.95;

/** The odds of an escape in the shape the traveller is in. */
const helped = (game: Game, odds: number) => Math.max(WORST, Math.min(BEST, odds + escapeShape(game)));

/** A species' English name with its article: "an Arctic skua". */
export const withArticle = (name: string) => `${/^(?!eu)[aeiou]/i.test(name) ? 'an' : 'a'} ${sentenceName(name)}`;

/** Words of an English name that keep their capital in a sentence. */
const PROPER =
  /^(Eleonora|Arctic|Antarctic|African|American|Eurasian|European|Chinese|Carolina|South(?= polar)|Pacific)/;

/** A species' English name as it reads mid-sentence: "Arctic skua", but "great skua". */
export const sentenceName = (name: string): string =>
  PROPER.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);

/** A hunter closes in: dodge it, drop everything, or hide among others if there are any. */
function hunt(game: Game, journey: Journey, hunter: Species, isAmongKin: boolean): Happening {
  const name = withArticle(hunter.english);
  const hurt: Outcome = {
    text: `${capitalise(name)} caught {name}, and {name} got away hurt.`,
    energy: -6,
    health: -1,
  };
  return {
    id: `hunter-${hunter.key}`,
    title: `${capitalise(name)}, and it has seen you`,
    text: isAmongKin
      ? `You are not alone here. There are ${journey.crowd} all around you.`
      : 'There is nobody else here for it to look at.',
    speciesKey: hunter.key,
    cause: name,
    choices: [
      {
        label: journey.verbs.dodge,
        hint: 'Keep your meal, risk your neck',
        chance: helped(game, DODGE_CHANCE - hunter.value * DODGE_PER_TROUBLE),
        good: { text: `{name} dodged ${name}.` },
        bad: hurt,
      },
      isAmongKin
        ? {
            label: 'Vanish into the crowd',
            hint: 'Somebody will be slower than you',
            chance: helped(game, HIDE_CHANCE),
            good: { text: `{name} hid from ${name} in a crowd of ${journey.crowd}.`, energy: -3 },
            bad: hurt,
          }
        : {
            label: 'Run for it now',
            hint: 'Safe, but it wears you out',
            good: { text: `{name} fled from ${name}.`, energy: -14 },
          },
    ],
  };
}

/** A thief wants what the traveller has just caught. */
function robbery(game: Game, thief: Species, catchEnergy: number): Happening {
  const name = withArticle(thief.english);
  return {
    id: `thief-${thief.key}`,
    title: `${capitalise(name)} wants your dinner`,
    text: 'It would rather not hurt you. It would rather have what you are holding.',
    speciesKey: thief.key,
    cause: name,
    choices: [
      {
        label: 'Hold on tight',
        hint: 'Keep it all, or lose it and more',
        chance: helped(game, HOLD_CHANCE),
        good: { text: `{name} kept its dinner from ${name}.` },
        bad: { text: `${capitalise(name)} robbed {name} after a long chase.`, energy: -catchEnergy - 5 },
      },
      {
        label: 'Drop half',
        hint: 'It will go for the half that falls',
        good: { text: `{name} paid ${name} half a dinner to go away.`, energy: -Math.round(catchEnergy / 2) },
      },
    ],
  };
}

/** Text with a capital first letter. */
export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The meeting with whoever turned up as the traveller fed.
 * @param caught The food it has just caught, or null if it missed: a thief then has nothing to steal.
 */
export function encounter(
  game: Game,
  journey: Journey,
  species: Species,
  caught: StopOption | null,
  isAmongKin: boolean,
): Happening | null {
  if (species.role === 'hunter') return hunt(game, journey, species, isAmongKin);
  return caught ? robbery(game, species, caught.energy) : null;
}
