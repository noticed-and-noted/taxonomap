import { normalise } from '~/lib/data/name-index';
import { englishName, isEnglish } from '~/lib/species/names';

import { searchVernacular, suggestSpecies } from './species';
import type { Rank } from './types';

/**
 * Name search is behind an interface because GBIF's taxonomy is migrating to
 * ChecklistBank. Verified: /v1/species/suggest matches scientific names only,
 * and vernacular search ranks poorly, so the omnibox combines a baked
 * common-name index with these live providers.
 */
export interface NameHit {
  key: number;
  scientificName: string;
  commonName?: string;
  rank: Rank;
  /** Occurrence count when known (baked index), used for ranking. */
  count?: number;
  /** Every English name (live vernacular hits), so a hit can be ranked by the alias GBIF matched. */
  englishNames?: string[];
  /** The other English name that matched the query, shown beside the main one. */
  matchedName?: string;
  /** iNaturalist's name is still being looked up, so `commonName` (GBIF's, kept if it has none) isn't shown yet. */
  isNamePending?: true;
  source: 'index' | 'suggest' | 'vernacular';
}

export interface NameSearchProvider {
  readonly id: string;
  search(query: string, signal?: AbortSignal): Promise<NameHit[]>;
}

export const gbifSuggestProvider: NameSearchProvider = {
  id: 'gbif-suggest',
  async search(query, signal) {
    const response = await suggestSpecies(query, { limit: 20 }, signal);
    return response
      .filter((hit) => !hit.synonym)
      .map((hit) => ({
        key: hit.key,
        scientificName: hit.canonicalName ?? hit.scientificName,
        rank: hit.rank,
        source: 'suggest' as const,
      }));
  },
};

export const gbifVernacularProvider: NameSearchProvider = {
  id: 'gbif-vernacular',
  async search(query, signal) {
    const response = await searchVernacular(query, { limit: 10 }, signal);
    return response.results.map((hit) => {
      const names = hit.vernacularNames ?? [];
      const common = englishName(names, hit.key);
      const englishNames = names.filter(isEnglish).map((name) => name.vernacularName);
      return {
        key: hit.key,
        scientificName: hit.canonicalName ?? hit.scientificName,
        rank: hit.rank,
        ...(common && { commonName: common }),
        ...(englishNames.length && { englishNames }),
        source: 'vernacular' as const,
      };
    });
  },
};

/** Broadest rank first; ranks not listed sort after these. */
const RANK_ORDER: readonly Rank[] = [
  'KINGDOM',
  'PHYLUM',
  'CLASS',
  'ORDER',
  'FAMILY',
  'GENUS',
  'SPECIES',
  'SUBSPECIES',
  'VARIETY',
  'FORM',
];

function rankPosition(rank: Rank): number {
  const position = RANK_ORDER.indexOf(rank);
  return position === -1 ? RANK_ORDER.length : position;
}

/**
 * Hits named exactly what was typed first, then broadest rank first (genus before species), keeping relevance order
 * within each.
 * @param text What was typed.
 */
export function sortByRank(hits: readonly NameHit[], text: string): NameHit[] {
  const typed = normalise(text);
  const isExact = (hit: NameHit) =>
    [hit.commonName, hit.scientificName].some((name) => normalise(name ?? '') === typed);
  return [...hits].sort(
    (first, second) =>
      Number(isExact(second)) - Number(isExact(first)) || rankPosition(first.rank) - rankPosition(second.rank),
  );
}
