/**
 * What the results panel's action bar offers for the selected species or the open record:
 * its main action (shown on the bar, and run by Enter on a species) and the rest of the menu.
 */
import { useStore } from '@nanostores/vue';
import { computed, type Ref } from 'vue';
import type { BarAction } from '~/components/molecules/ActionBar.vue';
import type { Occurrence } from '~/lib/gbif';
import { aboutKey } from '~/lib/record-fields';
import type { SpeciesRow } from '~/lib/species/groups';
import { $speciesManifest, speciesPath } from '~/lib/species/links';
import { $flyTo } from '~/stores/map-messages';
import { openShare } from '~/stores/share';
import { replaceTaxa } from '~/stores/taxon';

/** How far in "Show on map" zooms to a record: close enough to see its surroundings. */
const RECORD_ZOOM = 12;
const GBIF_OCCURRENCE_PAGE = 'https://www.gbif.org/occurrence/';

/** What the bar acts on, with its menu's name for it. */
export interface ActionSubject {
  name: string;
  primary: BarAction;
  actions: BarAction[];
}

/** Inputs for `useResultsActions`. */
export interface ResultsActionsOptions {
  tab: Readonly<Ref<'species' | 'records'>>;
  selectedSpecies: Readonly<Ref<SpeciesRow | null>>;
  openRecord: Readonly<Ref<Occurrence | null>>;
  /** The selected species' name as the list shows it. */
  speciesName: (row: SpeciesRow) => string;
  /** Switches to the records tab, listing one species. */
  seeRecordsOf: (row: SpeciesRow) => void;
}

/**
 * @returns The subject the bar acts on, or null when nothing is selected on the tab shown.
 */
export function useResultsActions(options: ResultsActionsOptions) {
  const manifest = useStore($speciesManifest);

  /** Opens a page in this tab, as the panel's links do. */
  const visit = (href: string) => window.location.assign(href);

  /** The species actions: filter the map to it, its page, its records and its name. */
  function speciesSubject(row: SpeciesRow): ActionSubject {
    const name = options.speciesName(row);
    return {
      name,
      primary: {
        label: 'Show on map',
        keyHint: '↵',
        run: () => replaceTaxa({ key: row.key, scientificName: row.scientificName, rank: 'SPECIES' }),
      },
      actions: [
        { label: 'Open species page', run: () => visit(speciesPath(row.key, manifest.value)) },
        { label: 'See its records', run: () => options.seeRecordsOf(row) },
        { label: 'Copy scientific name', run: () => void navigator.clipboard.writeText(row.scientificName) },
      ],
    };
  }

  /** The record actions: fly to it, its species page, GBIF's page and the share card. */
  function recordSubject(record: Occurrence): ActionSubject {
    const { decimalLongitude: lng, decimalLatitude: lat } = record;
    const taxonKey = aboutKey(record);
    const actions: BarAction[] = [
      { label: 'Open on GBIF', run: () => window.open(`${GBIF_OCCURRENCE_PAGE}${record.key}`, '_blank', 'noopener') },
      { label: 'Share record', run: () => openShare(record.key) },
    ];
    if (taxonKey)
      actions.unshift({ label: 'Open species page', run: () => visit(speciesPath(taxonKey, manifest.value)) });
    const name = record.vernacularName ?? record.scientificName ?? 'Record';
    // A record without coordinates can't be shown, so its first other action leads instead.
    if (lng === undefined || lat === undefined) return { name, primary: actions[0]!, actions: actions.slice(1) };
    const showOnMap = () => $flyTo.set({ kind: 'point', lng, lat, zoom: RECORD_ZOOM });
    return { name, primary: { label: 'Show on map', run: showOnMap }, actions };
  }

  return computed<ActionSubject | null>(() => {
    if (options.tab.value === 'species') {
      return options.selectedSpecies.value ? speciesSubject(options.selectedSpecies.value) : null;
    }
    return options.openRecord.value ? recordSubject(options.openRecord.value) : null;
  });
}
