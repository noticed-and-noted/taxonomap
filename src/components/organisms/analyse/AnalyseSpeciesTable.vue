<script setup lang="ts">
/**
 * Analyse's picker, in two steps: Migration or Spread, then a species. Empty, the search suggests the hand-picked
 * starting list; typing narrows that list and, through the shared name search, finds more species in GBIF below it.
 * With nothing typed, only the species that suit the chosen view show. Each row opens its species in that view.
 */
import { useStore } from '@nanostores/vue';
import { computed, ref, watch } from 'vue';
import InfoTip from '~/components/molecules/InfoTip.vue';
import SearchInput from '~/components/molecules/SearchInput.vue';
import { useLeadPhotos } from '~/composables/useLeadPhotos';
import { useNameSearch } from '~/composables/useNameSearch';
import { introducedTags } from '~/lib/analyse/introduced';
import { migrationTags } from '~/lib/analyse/migration';
import {
  filterStartingSpecies,
  speciesForView,
  STARTING_SPECIES,
  type AnalyseTag,
} from '~/lib/analyse/starting-species';
import { $analyseView } from '~/stores/analyse';
import AnalyseSpeciesRow from './AnalyseSpeciesRow.vue';
import AnalyseViewChoice from './AnalyseViewChoice.vue';

/** A row: a starting species, or a GBIF search hit. */
interface PickerRow {
  key: number;
  commonName: string | undefined;
  scientificName: string;
  tags: readonly AnalyseTag[];
}

const MAX_SEARCH_HITS = 20;
/** Ranks a pattern can be drawn for: a species, or a subspecies when that's what the name finds. */
const ANALYSABLE_RANKS = new Set(['SPECIES', 'SUBSPECIES', 'VARIETY', 'FORM']);

const query = ref('');
const { hits, loading, failed, answered, search, settle } = useNameSearch({ max: MAX_SEARCH_HITS });
watch(query, (text) => search(text));

const view = useStore($analyseView);
const isTyping = computed(() => query.value.trim() !== '');
/** With nothing typed, the species that suit the chosen view; typed, matches from the whole list, so both views'. */
const pickedRows = computed<readonly PickerRow[]>(() =>
  isTyping.value ? filterStartingSpecies(query.value) : speciesForView(STARTING_SPECIES, view.value),
);

/** Tags for search hits: Migrates from the EOL table, Introduced or Invasive from the GRIIS one. */
const searchTags = ref(new Map<number, readonly AnalyseTag[]>());
/** GBIF's hits for the typed text, less the species the starting list already shows. */
const gbifRows = computed<PickerRow[]>(() => {
  if (!isTyping.value) return [];
  const picked = new Set(pickedRows.value.map((row) => row.key));
  return hits.value
    .filter((hit) => ANALYSABLE_RANKS.has(hit.rank) && !picked.has(hit.key))
    .map((hit) => {
      const tags = searchTags.value.get(hit.key) ?? [];
      return { key: hit.key, commonName: hit.commonName, scientificName: hit.scientificName, tags };
    });
});

/** Keys already looked up, so new tags (which rebuild the rows) don't start the lookup again. */
const taggedKeys = new Set<number>();
watch(
  () => hits.value.map((hit) => hit.key).join(),
  async () => {
    const keys = hits.value.map((hit) => hit.key).filter((key) => !taggedKeys.has(key));
    if (!keys.length) return;
    for (const key of keys) taggedKeys.add(key);
    // Without a table the rows still work, just without its tags.
    const [migrants, introduced] = await Promise.all([
      migrationTags(keys).catch(() => undefined),
      introducedTags(keys).catch(() => undefined),
    ]);
    const found = new Map(searchTags.value);
    for (const key of keys) {
      const tags = [migrants?.get(key), introduced?.get(key)].filter((tag) => tag !== undefined);
      if (tags.length) found.set(key, tags);
    }
    searchTags.value = found;
  },
);

const allRows = computed(() => [...pickedRows.value, ...gbifRows.value]);
const { images, commonNames, isPending } = useLeadPhotos(() =>
  allRows.value.map((row) => ({ key: row.key, rank: 'SPECIES' as const })),
);

/** Only while typing: with nothing typed, the list is the view's examples and needs no count. */
const countLabel = computed(() => {
  if (!isTyping.value) return '';
  const pickedText = `${pickedRows.value.length} of ${STARTING_SPECIES.length} examples`;
  return gbifRows.value.length ? `${pickedText} · ${gbifRows.value.length} more in GBIF` : pickedText;
});
/** GBIF is searched from this many letters (as the shared name search does). */
const MIN_SEARCH_LENGTH = 2;
/** GBIF has answered the typed text (or failed, or wasn't asked), so an empty list means no matches. */
const isSettled = computed(
  () =>
    query.value.trim().length < MIN_SEARCH_LENGTH || failed.value || (answered.value === query.value && !loading.value),
);

/** The name a row leads with: its common name if it has one. */
function displayName(row: PickerRow): string {
  return row.commonName ?? commonNames.value.get(row.key) ?? row.scientificName;
}
</script>

<template>
  <!-- The panel's height on wider screens, so the list scrolls inside it; most of the screen in the phone sheet. -->
  <div class="flex flex-col gap-3 sm:h-full">
    <h3 class="step"><span class="text-accent">1.</span> Choose a view</h3>
    <AnalyseViewChoice class="-mt-1" data-tour="analyse-views" />

    <h3 class="step mt-1"><span class="text-accent">2.</span> Pick a species</h3>

    <SearchInput
      v-model="query"
      :loading="loading"
      placeholder="Search any species"
      aria-label="Search species"
      @keydown.enter.prevent="settle"
    />

    <p v-if="countLabel" class="-mt-1 text-xs text-subtle tabular-nums" aria-live="polite">{{ countLabel }}</p>

    <div data-tour="analyse-species" class="species-box flex min-h-0 flex-1 flex-col rounded-md border border-border">
      <div v-if="allRows.length" class="min-h-48 flex-1 overflow-y-auto overscroll-contain">
        <ul v-if="pickedRows.length" aria-label="Species">
          <AnalyseSpeciesRow
            v-for="row in pickedRows"
            :key="row.key"
            :species-key="row.key"
            :name="displayName(row)"
            :scientific-name="row.scientificName"
            :tags="row.tags"
            :image="images.get(row.key)"
            :is-photo-pending="isPending(row.key)"
          />
        </ul>
        <section v-if="gbifRows.length" aria-labelledby="more-in-gbif">
          <h3
            id="more-in-gbif"
            class="border-b border-border bg-surface-2 px-3 py-1.5 font-sans text-xs font-normal text-subtle"
            :class="{ 'border-t': pickedRows.length }"
          >
            More species in GBIF
          </h3>
          <ul aria-label="More species in GBIF">
            <AnalyseSpeciesRow
              v-for="row in gbifRows"
              :key="row.key"
              :species-key="row.key"
              :name="displayName(row)"
              :scientific-name="row.scientificName"
              :tags="row.tags"
              :image="images.get(row.key)"
              :is-photo-pending="isPending(row.key)"
            />
          </ul>
        </section>
      </div>

      <p v-else-if="isSettled" class="flex-1 px-3 py-4 text-[0.8125rem]">No species match “{{ query }}”.</p>
      <p v-else class="flex-1 px-3 py-4 text-[0.8125rem] text-subtle">Searching GBIF…</p>

      <div class="flex items-start gap-1 border-t border-border py-1.5 pr-1 pl-3 text-[0.6875rem] text-subtle">
        <p class="grow py-1">
          Example species are picked to best show the analyse features. Search to find any species recorded in GBIF.
        </p>
        <!-- The sources run long, so they wait in a tip; it opens up and to the left, clear of the panel's foot and edge. -->
        <InfoTip label="Where the tags come from" above align-end>
          <span class="block">
            Migrate tags come from trait data gathered by the
            <a href="https://eol.org" target="_blank" rel="noopener">Encyclopedia of Life</a> from
            <a href="https://animaldiversity.org" target="_blank" rel="noopener">Animal Diversity Web</a>, Sibly et al.
            (2012), MADtraits and FishMed (Albouy et al. 2015), and
            <a href="https://doi.org/10.3897/BDJ.2.e1024" target="_blank" rel="noopener">Polytraits</a>
            (Faulwetter et al. 2014).
          </span>
          <span class="mt-1.5 block">
            Introduced and invasive tags are adapted from the Global Register of Introduced and Invasive Species: the
            <a href="https://doi.org/10.5281/zenodo.6348164" target="_blank" rel="noopener">Country Compendium</a>
            (Pagad et al. 2022) and the
            <a href="https://www.gbif.org/publisher/cdef28b1-db4e-4c58-aa71-3c5238c2d0b5" target="_blank" rel="noopener"
              >country checklists published since by ISSG</a
            >
            on GBIF, matched to GBIF species.
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.
          </span>
        </InfoTip>
      </div>
    </div>
  </div>
</template>

<style scoped>
.step {
  font-family: var(--font-sans);
  font-size: 0.875rem;
  font-weight: 500;
}
/* About the full-height sheet's body, less the search, as Near me's lists. */
@media (max-width: 639px) {
  .species-box {
    flex: none;
    height: 75dvh;
  }
}
</style>
