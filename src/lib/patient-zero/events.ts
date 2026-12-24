/** What turns up between turns, with a choice to make. Those marked with a year really happened, more or less. */
import { capitalise } from '~/lib/format';
import { chance, shuffled } from '~/lib/long-way/random';
import { yearOf } from './calendar';
import { heldCountries, worldShare } from './territory';
import type { Effect, EventChoice, Game, GameEvent, InvaderId, Table } from './types';

interface Rule {
  event: GameEvent;
  /** Only for this invader. */
  invader?: InvaderId;
  from?: number;
  until?: number;
  /** Only once the world is this alarmed. */
  alarm?: number;
  /** Only once it lives in this many countries. */
  countries?: number;
}

const RULES: readonly Rule[] = [
  {
    event: {
      ...{ id: 'collector', title: 'A collector wants a pair' },
      text: 'A gentleman with a private garden is asking the docks for something exotic.',
      choices: [
        {
          ...{ label: 'Climb into his hatbox', chance: 0.7 },
          good: { text: 'The gate of his garden didn’t close properly. You have a new home.', landings: 1 },
          bad: { text: 'He preferred butterflies. The hatbox went overboard.' },
        },
        { label: 'Stay and study his library', good: { text: 'His atlas was very useful.', points: 4 } },
      ],
    },
    until: 1950,
  },
  {
    event: {
      ...{ id: 'storm', title: 'A storm wrecks a freighter' },
      text: 'Its cargo is washing up on a coast you have never seen, and you were in the cargo.',
      choices: [
        {
          ...{ label: 'Swim for it', chance: 0.6 },
          good: { text: 'You crawled ashore. Nobody was looking.', landings: 1 },
          bad: { text: 'It was further than it looked.' },
        },
        { label: 'Ride the wreck home', good: { text: 'Those who came back were the tough ones.', points: 5 } },
      ],
    },
  },
  {
    event: {
      ...{ id: 'war', title: 'The world is at war' },
      text: 'Troop ships are crossing every ocean, and nobody is checking the straw.',
      choices: [
        {
          label: 'Travel with the troops',
          good: { text: 'You came ashore with the supplies, twice.', landings: 2, notice: 4 },
        },
        { label: 'Enjoy being ignored', good: { text: 'Everybody forgot about you for a while.', notice: -20 } },
      ],
    },
    ...{ from: 1914, until: 1945 },
  },
  {
    event: {
      ...{ id: 'poster', title: 'You are on a poster' },
      text: '“Have you seen this pest?” It isn’t your best side.',
      choices: [
        {
          ...{ label: 'Have the posters eaten', chance: 0.55 },
          good: { text: 'No posters, no pest.', notice: -18 },
          bad: { text: 'You were photographed eating a poster.', notice: 10 },
        },
        { label: 'Keep one', good: { text: 'Fame has its uses.', points: 6, notice: 5 } },
      ],
    },
    countries: 4,
  },
  {
    event: {
      ...{ id: 'poison', title: 'They have found a poison that works' },
      text: 'It is being spread where you are thickest on the ground.',
      choices: [
        {
          label: 'Sit it out',
          good: { text: 'Many died. Their grandchildren won’t even notice the taste.', cull: 0.35, points: 14 },
        },
        { label: 'Scatter', good: { text: 'You left in every direction at once, which was noticed.', notice: 9 } },
      ],
    },
    countries: 6,
  },
  {
    event: {
      ...{ id: 'mascot', title: 'A football team wants you as its mascot' },
      text: 'It is a small club, but the scarves are nice.',
      choices: [
        { label: 'Accept', good: { text: 'It is hard to exterminate a mascot.', notice: -14 } },
        { label: 'Hold out for money', good: { text: 'They paid in chips.', points: 7 } },
      ],
    },
    ...{ from: 1920, countries: 5 },
  },
  {
    event: {
      ...{ id: 'container', title: 'Boxes, all the same size' },
      text: 'Someone has started packing the world’s cargo into steel containers. They are dark, dry and hardly ever opened.',
      choices: [
        { label: 'Move in at once', good: { text: 'Two boxes, two continents.', landings: 2 } },
        { label: 'Learn the timetable', good: { text: 'You know the sailings better than the captains.', points: 10 } },
      ],
    },
    ...{ from: 1956, until: 1985 },
  },
  {
    event: {
      ...{ id: 'app', title: 'There is an app for reporting you' },
      text: 'Millions of people with phones are photographing everything that moves, and some things that don’t.',
      choices: [
        {
          ...{ label: 'Pose as something rare', chance: 0.5 },
          good: { text: 'They put a fence round you, to protect you.', notice: -22 },
          bad: { text: 'An expert corrected the label within four minutes.', notice: 12 },
        },
        { label: 'Hide', good: { text: 'You missed your moment, but so did they.', points: 6 } },
      ],
    },
    from: 2008,
  },
  {
    event: {
      ...{ id: 'summit', title: 'A world summit about you' },
      text: 'A hundred and ninety delegates have flown in to agree on what to do.',
      choices: [
        {
          ...{ label: 'Get into the catering', chance: 0.6 },
          good: { text: 'The summit ended early. Nothing was signed.', notice: -25 },
          bad: { text: 'You were found in the soup. The vote was unanimous.', notice: 14 },
        },
        {
          label: 'Travel home with the delegates',
          good: { text: 'In every direction, first class.', landings: 2, notice: 6 },
        },
      ],
    },
    ...{ from: 1960, alarm: 45 },
  },
  {
    event: {
      ...{ id: 'museum', title: 'A museum wants a specimen' },
      text: 'They would like it stuffed.',
      choices: [
        { label: 'Send a cousin', good: { text: 'He looks very dignified.', points: 5 } },
        {
          ...{ label: 'Go in person, alive', chance: 0.65 },
          good: { text: 'The crates in the basement were going abroad.', landings: 1 },
          bad: { text: 'The curator had a cat.', cull: 0.1 },
        },
      ],
    },
  },
  {
    event: {
      ...{ id: 'schieffelin', title: 'New York, 1890, again' },
      text: 'A society that thinks America needs Europe’s birds is opening cages in a park. It really happened.',
      choices: [
        { label: 'Get in the cage', good: { text: 'You were let go with speeches.', landings: 1, notice: -5 } },
        { label: 'Decline', good: { text: 'You prefer to make your own way.', points: 5 } },
      ],
    },
    ...{ invader: 'starling', until: 1930 },
  },
  {
    event: {
      ...{ id: 'beetles', title: 'Sugar growers have a beetle problem' },
      text: 'They have heard that you eat beetles, and they will pay your fare. In 1935 this really happened, in Queensland.',
      choices: [
        {
          label: 'Say you love beetles',
          good: { text: 'You have never eaten a cane beetle in your life.', landings: 2 },
        },
        { label: 'Be honest', good: { text: 'They respected that. They still smell of toad.', points: 6, notice: -8 } },
      ],
    },
    ...{ invader: 'toad', from: 1920, until: 1960 },
  },
  {
    event: {
      ...{ id: 'flower-show', title: 'You are the star of a flower show' },
      text: 'Every visitor may take one home for the pond.',
      choices: [
        {
          label: 'Go home with everybody',
          good: { text: 'Ponds overflow into rivers. People never think of that.', landings: 2 },
        },
        { label: 'Win the prize', good: { text: 'Best in show. Who would weed out a winner?', notice: -20 } },
      ],
    },
    ...{ invader: 'hyacinth', until: 1970 },
  },
  {
    event: {
      ...{ id: 'tyres', title: 'A shipload of used tyres' },
      text: 'Each one holds a little rainwater. You couldn’t have designed it better. This is how you really did it.',
      choices: [
        { label: 'Lay eggs in all of them', good: { text: 'It rained on arrival.', landings: 2, notice: 3 } },
        {
          label: 'Lay eggs in the best one',
          good: { text: 'A quiet start, in very good rubber.', landings: 1, points: 4 },
        },
      ],
    },
    ...{ invader: 'mosquito', from: 1945 },
  },
  {
    event: {
      ...{ id: 'ballast', title: 'A freighter takes on ballast' },
      text: 'It is pumping up thousands of tonnes of harbour water, and you are in it. This is how you really did it.',
      choices: [
        { label: 'Go with the flow', good: { text: 'Pumped out into a lake the size of a country.', landings: 2 } },
        { label: 'Hold on to the hull', good: { text: 'Slower, but the view was better.', landings: 1, points: 4 } },
      ],
    },
    ...{ invader: 'mussel', from: 1930 },
  },
  {
    event: {
      ...{ id: 'helicopters', title: 'Helicopters, dropping bait' },
      text: 'It worked on South Georgia, which really did get rid of its rats.',
      choices: [
        { label: 'Eat none of it', good: { text: 'It took discipline. Not all of you had it.', cull: 0.2, points: 8 } },
        { label: 'Board a helicopter', good: { text: 'It landed somewhere nicer.', landings: 1, notice: 8 } },
      ],
    },
    ...{ invader: 'rat', from: 1990 },
  },
];

/** Chance of something turning up in a turn, and the turn before which nothing does. */
const EVENT_CHANCE = 0.34;
const FIRST_EVENT_TURN = 2;

/** An event by its id. */
export const eventOf = (id: string): GameEvent => RULES.find(({ event }) => event.id === id)!.event;

const effectText = ({ landings = 0, points, notice = 0, cull }: Effect): string => {
  const parts = [
    landings > 0 && (landings === 1 ? 'a new colony' : `${landings} new colonies`),
    points && `${points} points`,
    cull && `lose ${Math.round(cull * 100)}% in your fullest country`,
    notice !== 0 && (notice < 0 ? 'countries forget you a little' : 'countries notice you more'),
  ];
  return parts.filter(Boolean).join(', ') || 'nothing happens';
};

/** What a choice does, and its odds where it can go wrong. */
export function choiceText({ chance: odds, good, bad }: EventChoice): string {
  if (odds === undefined || !bad) return capitalise(effectText(good));
  return `${Math.round(odds * 100)}% chance: ${effectText(good)}. If not: ${effectText(bad)}`;
}

const isPossible = (rule: Rule, game: Game, table: Table) => {
  const year = yearOf(game.turn);
  return (
    !game.seenEvents.includes(rule.event.id) &&
    (rule.invader ?? game.invader) === game.invader &&
    year >= (rule.from ?? year) &&
    year <= (rule.until ?? year) &&
    game.alarm >= (rule.alarm ?? 0) &&
    heldCountries(game, table.world).size >= (rule.countries ?? 1)
  );
};

/** What turns up this turn, if anything; an invader's own story comes before the others. */
export function nextEvent(game: Game, table: Table): string | null {
  if (game.turn < FIRST_EVENT_TURN || worldShare(game, table) === 0) return null;
  if (chance(game.seed, game.turn, 'event') >= EVENT_CHANCE) return null;
  const possible = shuffled(
    RULES.filter((rule) => isPossible(rule, game, table)),
    ...[game.seed, game.turn, 'which'],
  );
  return (possible.find((rule) => rule.invader) ?? possible[0])?.event.id ?? null;
}
