/** Introduced and Invasive tags for Analyse's picker, from the baked GRIIS table. */
import { introducedRange, type IntroducedRange } from '~/lib/species/introduced';
import type { AnalyseTag } from './starting-species';

/** The tag a range earns: Invasive if any country lists it so, otherwise Introduced. */
export function introducedTag(range: IntroducedRange | null): AnalyseTag | undefined {
  if (!range) return undefined;
  return range.invasive.length ? 'Invasive' : 'Introduced';
}

/** The introduced tags for those of `keys` GRIIS lists. */
export async function introducedTags(keys: readonly number[]): Promise<Map<number, AnalyseTag>> {
  const ranges = await Promise.all(keys.map((key) => introducedRange(key)));
  const tags = new Map<number, AnalyseTag>();
  keys.forEach((key, index) => {
    const tag = introducedTag(ranges[index] ?? null);
    if (tag) tags.set(key, tag);
  });
  return tags;
}
