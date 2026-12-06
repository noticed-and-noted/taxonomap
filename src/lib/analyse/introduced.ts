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
  const tagged = await Promise.all(keys.map(async (key) => ({ key, tag: introducedTag(await introducedRange(key)) })));
  const tags = new Map<number, AnalyseTag>();
  for (const { key, tag } of tagged) if (tag) tags.set(key, tag);
  return tags;
}
