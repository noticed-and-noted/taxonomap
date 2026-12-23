/** What the header search lists besides its results: the modes and pages to go to, and the recent searches. */
import { useStore } from '@nanostores/vue';
import { computed, type Ref } from 'vue';
import type { OmniboxGroup, OmniboxListOption } from '~/components/organisms/site/omniboxOptions';
import { DESTINATIONS, destinationsMatching, type Destination, type DestinationId } from '~/lib/destinations';
import { TOUCH_QUERY } from '~/lib/breakpoints';
import { $mapDestination } from '~/stores/destination';
import { $recentSearches, type RecentSearch } from '~/stores/recent-searches';

/** No row highlighted. */
const NO_ROW = -1;

function recentOption(search: RecentSearch, index: number): OmniboxListOption {
  const id = `omni-recent-${index}`;
  return search.kind === 'taxon'
    ? { kind: 'taxon', id, hit: { ...search.taxon, source: 'index' }, isRecent: true }
    : { kind: 'place', id, place: search.place, isRecent: true };
}

/** The groups with any rows, each numbered on from the last. */
function numberGroups(groups: Omit<OmniboxGroup, 'start'>[]): OmniboxGroup[] {
  let start = 0;
  return groups
    .filter((group) => group.options.length)
    .map((group) => {
      const numbered = { ...group, start };
      start += group.options.length;
      return numbered;
    });
}

/** What the search box is doing, as `useOmniboxGoTo` reads it. */
export interface OmniboxState {
  query: Ref<string>;
  isOpen: Ref<boolean>;
  /** Showing place results, which are only places. */
  inPlaces: Ref<boolean>;
  /** The species, group or place results. */
  results: Ref<OmniboxListOption[]>;
  /** The page the search is on. */
  page: 'map' | 'tree' | 'about';
}

/**
 * The header search's rows in groups. Open with nothing typed (`isIdle`), it lists every mode and page, then the recent
 * searches; typing lists the modes and pages it matches ahead of the results.
 */
export function useOmniboxGoTo({ query, isOpen, inPlaces, results, page }: OmniboxState) {
  const recentSearches = useStore($recentSearches) as Ref<readonly RecentSearch[]>;
  const mapDestination = useStore($mapDestination);
  // Only while open, so the server's HTML never holds what only the browser knows.
  const isIdle = computed(() => isOpen.value && !query.value.trim());

  function isCurrent(id: DestinationId) {
    return page === 'map' ? id === mapDestination.value : id === page;
  }

  const destinationOption = (destination: Destination): OmniboxListOption => ({
    kind: 'destination',
    id: `omni-go-${destination.id}`,
    destination,
    isCurrent: isCurrent(destination.id),
  });

  const groups = computed<OmniboxGroup[]>(() => {
    if (isIdle.value) {
      return numberGroups([
        { id: 'go-to', label: 'Go to', options: DESTINATIONS.map(destinationOption) },
        { id: 'recent', label: 'Recent', options: recentSearches.value.map(recentOption) },
      ]);
    }
    const matches = inPlaces.value ? [] : destinationsMatching(query.value).map(destinationOption);
    return numberGroups([
      { id: 'pages', label: 'Modes and pages', options: matches },
      { id: 'results', ...(matches.length && { label: 'Species and groups' }), options: results.value },
    ]);
  });

  /** The row to highlight as the list opens: the first that goes somewhere new, or none on a touch screen's idle list. */
  function firstRow(): number {
    if (!isIdle.value) return 0;
    if (window.matchMedia(TOUCH_QUERY).matches) return NO_ROW;
    return isCurrent(DESTINATIONS[0]!.id) ? 1 : 0;
  }

  return { isIdle, groups, firstRow };
}
