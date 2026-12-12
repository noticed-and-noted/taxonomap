<script setup lang="ts">
/**
 * Results summary for the selected cell, or for every record the filters match
 * when no cell is selected: record count, a sortable species table that can be
 * narrowed to one group, the records, and radial seasonality; for a selected cell, its stats too.
 */
import { useStore } from '@nanostores/vue';
import { computed, onMounted, watch } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import RadialSeasonality from '~/components/molecules/RadialSeasonality.vue';
import { HEX_SPECIES, useHexSummary } from '~/composables/useHexSummary';
import { full } from '~/lib/format';
import { loadSpeciesManifest } from '~/lib/species/links';
import { $hexTab, $openRecord, $selectedHex, type HexTab } from '~/stores/explorer';
import { $hexGeometry } from '~/stores/map-messages';
import { $taxa } from '~/stores/taxon';
import CellStats from './CellStats.vue';
import HexRecords from './HexRecords.vue';
import SpeciesTable from './SpeciesTable.vue';

const { loading, error, count, months, classes, species, cellSpecies, group, pickGroup, reload } = useHexSummary();
const taxa = useStore($taxa);
const selectedKeys = computed(() => taxa.value.map((taxon) => taxon.key));
/** Records with no species key (named only to genus or above), which the species list leaves out. */
const unlisted = computed(() => {
  if (group.value !== null || count.value === null) return 0;
  return count.value - species.value.reduce((total, row) => total + row.records, 0);
});
const tableNote = computed(() => {
  if (species.value.length >= HEX_SPECIES) return `the ${HEX_SPECIES} most recorded`;
  if (unlisted.value <= 0) return undefined;
  return `${full(unlisted.value)} record${unlisted.value === 1 ? '' : 's'} not identified to species`;
});
onMounted(() => void loadSpeciesManifest());
const geometry = useStore($hexGeometry);
const hex = useStore($selectedHex);
// A link or reload with a record open opens the records on it.
if ($openRecord.get() !== null) $hexTab.set('records');
const TAB_LABELS: Readonly<Record<HexTab, string>> = { species: 'Species', records: 'Records', stats: 'Stats' };
const storedTab = useStore($hexTab);
const tabs = computed((): HexTab[] => (hex.value ? ['species', 'records', 'stats'] : ['species', 'records']));
/** The tab shown: Stats falls back to Species while no cell is selected. */
const tab = computed(() => (tabs.value.includes(storedTab.value) ? storedTab.value : 'species'));
const pickTab = (mode: HexTab) => $hexTab.set(mode);
watch(tab, (mode) => mode === 'species' && $openRecord.set(null));
</script>

<template>
  <div v-if="hex && !geometry" role="status" aria-label="Finding the selected cell">
    <SkeletonBlock height="1.875rem" width="50%" />
    <p class="mt-1 text-sm text-subtle">Finding the selected cell on the map…</p>
  </div>

  <div v-else class="hex-panel space-y-5">
    <InlineAlert v-if="error" :kind="error" @retry="reload">
      {{
        error === 'unavailable'
          ? 'GBIF is busy right now, so this cell could not be summarised.'
          : 'This cell could not be summarised.'
      }}
    </InlineAlert>

    <template v-else>
      <section aria-live="polite">
        <!-- The count's size: a text-3xl number over a text-sm line. -->
        <div v-if="loading && count === null">
          <SkeletonBlock height="1.875rem" width="50%" label="Loading record count" />
          <div class="mt-1 flex h-5 items-center" aria-hidden="true">
            <SkeletonBlock height="0.75rem" width="8rem" />
          </div>
        </div>
        <template v-else-if="count !== null">
          <p class="font-display text-3xl leading-none tabular-nums">{{ full(count) }}</p>
          <p class="mt-1 text-sm text-muted">
            record{{ count === 1 ? '' : 's' }}{{ hex ? ' in this cell' : ''
            }}<span v-if="taxa.length === 1">
              for <span v-if="taxa[0]?.commonName">{{ taxa[0].commonName }}</span
              ><span v-else class="sci-name">{{ taxa[0]?.scientificName }}</span></span
            ><span v-else-if="taxa.length"> for {{ taxa.length }} selected taxa</span>
          </p>
        </template>
      </section>

      <p v-if="!loading && count === 0" class="rounded-md bg-surface-2 p-3 text-sm text-muted">
        No records match the current filters here. Try widening the year range or removing a filter.
      </p>

      <section v-if="loading || count">
        <div role="tablist" aria-label="Cell lists" class="mb-2 flex gap-1 border-b border-border text-sm">
          <button
            v-for="mode in tabs"
            :key="mode"
            role="tab"
            type="button"
            :aria-selected="tab === mode"
            class="-mb-px border-b-2 px-3 py-1.5"
            :class="tab === mode ? 'border-accent text-text' : 'border-transparent text-muted hover:text-text'"
            @click="pickTab(mode)"
          >
            {{ TAB_LABELS[mode] }}
          </button>
        </div>
        <div v-if="tab === 'species'" role="tabpanel" aria-label="Species">
          <SpeciesTable
            :rows="species"
            :groups="classes"
            :loading="loading"
            :selected="selectedKeys"
            :note="tableNote"
            :group="group"
            @update:group="pickGroup"
          />
        </div>
        <div v-else-if="tab === 'records'" role="tabpanel" aria-label="Records">
          <HexRecords :species="cellSpecies" />
        </div>
        <div v-else role="tabpanel" aria-label="Stats">
          <CellStats />
        </div>
      </section>

      <RadialSeasonality v-if="count && tab !== 'stats'" :counts="months" title="Records by month" />
    </template>
  </div>
</template>
