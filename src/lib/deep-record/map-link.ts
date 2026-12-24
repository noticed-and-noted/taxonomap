/** Links from an answer to the records behind it, on the map. */
import { serializeRange } from '~/lib/dates';
import { COUNTED_BASIS, FIRST_YEAR } from './answers';
import { PLACES, type Question } from './questions';

/**
 * The map showing a species' records as the question counted them. The map has no country filter, so a question about
 * one country opens over it instead.
 * @param key The species' GBIF key.
 */
export function recordsLink(key: number, question: Question): string {
  const params = new URLSearchParams({
    taxon: String(key),
    when: serializeRange({ unit: 'y', from: `${FIRST_YEAR}-01-01`, to: null }),
    basis: COUNTED_BASIS.join(','),
    panel: 'results',
    ...(question.country && { view: PLACES[question.country].view }),
  });
  return `/?${params}`;
}
