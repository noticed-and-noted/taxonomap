/** Turns a run's diary into a short story. */
import { dateLabel } from './calendar';
import { sentenceName } from './encounters';
import type { World, Game, Journey, Species, Entry } from './types';

/** Most moments a story tells between its first line and its last. */
const MOMENTS = 6;
const FAVOURITES = 3;

const list = (words: readonly string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** The entries that matter most, in the order they happened. */
function highlights(diary: readonly Entry[]): Entry[] {
  return diary
    .map((entry, order) => ({ entry, order }))
    .slice(1)
    .filter(({ entry }) => entry.weight > 1)
    .toSorted((left, right) => right.entry.weight - left.entry.weight || left.order - right.order)
    .slice(0, MOMENTS)
    .toSorted((left, right) => left.order - right.order)
    .map(({ entry }) => entry);
}

/** What the traveller lived on. */
function mealsLine(game: Game, species: readonly Species[]): string | undefined {
  const names = game.eaten.map((key) => sentenceName(species.find((food) => food.key === key)!.english));
  if (names.length === 0) return undefined;
  const others = names.length - FAVOURITES;
  const rest = others > 0 ? `, and ${others} other thing${others > 1 ? 's' : ''}` : '';
  return `It lived on ${list(names.slice(0, FAVOURITES))}${rest}.`;
}

/** How it ended, where. */
function lastLine({ name, ending, cell, day, marks }: Game, journey: Journey, world: World): string {
  const date = dateLabel(journey, day);
  const place = world.name(cell);
  const company = marks.includes('companion') ? ', with a youngster close behind' : '';
  switch (ending!.kind) {
    case 'arrived':
      return `On ${date}, ${name} reached ${journey.to.name}${company}.`;
    case 'late':
      return `By ${date} the season was over, and ${name} was still in ${place}.`;
    case 'starved':
      return `On ${date}, in ${place}, ${name} had nothing left.`;
    case 'hunted':
    case 'lost':
      return `That was ${date}, in ${place}. ${name} got no further.`;
  }
}

/** A finished run as a few sentences, for reading or sharing. */
export function tellStory(game: Game, journey: Journey, world: World, species: readonly Species[]): string[] {
  const meals = mealsLine(game, species);
  return [
    `On ${dateLabel(journey, 0)}, ${game.name} the ${sentenceName(journey.animal)} left ${journey.from.name}.`,
    ...highlights(game.diary).map(
      (entry) => `${dateLabel(journey, entry.day)}, ${world.name(entry.cell)}: ${entry.text}`,
    ),
    ...(meals ? [meals] : []),
    lastLine(game, journey, world),
  ];
}
