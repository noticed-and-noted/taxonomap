/** What About's tabs and title bar show of a species' data. */
import { IUCN_LABELS } from '~/lib/format';
import type { RedListStatus, SpeciesData, TaxonRef } from './data';
import { languageName, type NamesByLanguage } from './names';

/** Sounds comes last, as it joins once its recordings are found and must not move a tab about to be tapped. */
export const ABOUT_TABS = ['overview', 'range', 'stats', 'names', 'relatives', 'sounds'] as const;
export type AboutTab = (typeof ABOUT_TABS)[number];

/**
 * The tabs with something in them, in order; Overview always shows.
 * @param hasSounds Whether the species has recordings, which are looked up apart from its data.
 */
export function filledTabs(data: SpeciesData, hasSounds: boolean): AboutTab[] {
  const isFilled: Record<AboutTab, boolean> = {
    overview: true,
    range: data.countries.length > 0 || data.distribution !== undefined,
    stats: data.count > 0,
    names: data.vernacular.length > 0 || data.synonyms.length > 0,
    relatives: data.siblings.length > 0,
    sounds: hasSounds,
  };
  return ABOUT_TABS.filter((tab) => isFilled[tab]);
}

/** The month (from 0) with the most records and how many, or null when none has a month. */
export function busiestMonth(months: readonly number[]): { month: number; count: number } | null {
  const count = Math.max(0, ...months);
  return count ? { month: months.indexOf(count), count } : null;
}

/**
 * Common names by language with the viewer's own language first.
 * @param locale The viewer's locale, such as "fr-CA".
 */
export function viewerLanguageFirst(groups: readonly NamesByLanguage[], locale: string): NamesByLanguage[] {
  const viewerLanguage = languageName(locale.split('-')[0]);
  const isViewers = (group: NamesByLanguage) => group.language === viewerLanguage;
  return [...groups.filter(isViewers), ...groups.filter((group) => !isViewers(group))];
}

/** A lineage's taxa of the given ranks as links into the Tree of Life. */
export function lineageLinks(lineage: readonly TaxonRef[], ranks: readonly TaxonRef['rank'][]) {
  return lineage
    .filter((taxon) => ranks.includes(taxon.rank))
    .map((taxon) => ({ label: taxon.name, href: `/tree/?focus=${taxon.key}` }));
}

/** A Red List category as shown: its code, name, colours and IUCN's page on the species; null when it has none. */
export function redListLabel(status: RedListStatus | undefined) {
  if (!status) return null;
  const code = status.code.toLowerCase();
  return {
    code: status.code,
    label: IUCN_LABELS[status.code] ?? status.code,
    colours: { background: `var(--iucn-${code})`, color: `var(--iucn-${code}-text)` },
    // IUCN redirects a bare taxon ID to its latest assessment.
    href: status.iucnTaxonId && `https://www.iucnredlist.org/species/${status.iucnTaxonId}`,
  };
}
