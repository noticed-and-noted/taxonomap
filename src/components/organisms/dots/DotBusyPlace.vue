<script setup lang="ts">
/**
 * A picked place with too many records to list: its totals, why there are so many when they are only rounded there, and
 * its species and sources. The rest is Explore's to show.
 */
import { computed, ref } from 'vue';
import PanelTabs, { type PanelTab } from '~/components/atoms/PanelTabs.vue';
import StatsStrip from '~/components/molecules/StatsStrip.vue';
import type { BusyPlace } from '~/composables/useDotPlace';
import { compact, distance, full, percent } from '~/lib/format';
import { openAbout } from '~/stores/about';
import { exploreDot } from '~/stores/dot-explore';
import DotBar from './DotBar.vue';

type Tab = 'species' | 'sources';
const TABS: readonly PanelTab<Tab>[] = [
  { value: 'species', label: 'Species' },
  { value: 'sources', label: 'Sources' },
];
/** Past this share, "nearly all" reads truer than a percentage. */
const NEARLY_ALL = 0.9;

const props = defineProps<{ count: number; busy: BusyPlace }>();

const tab = ref<Tab>('species');
const cells = computed(() => [
  { label: 'Records', value: full(props.count), loadingLabel: '' },
  { label: 'Species', value: compact(props.busy.speciesTotal), loadingLabel: '' },
  { label: 'Since', value: props.busy.since === null ? 'Not given' : String(props.busy.since), loadingLabel: '' },
]);
const roundedShare = computed(() => {
  const share = (props.busy.square?.records ?? 0) / props.count;
  return share > NEARLY_ALL ? 'Nearly all' : percent(share);
});
const mostSpecies = computed(() => props.busy.species[0]?.records ?? 1);
const mostFromSource = computed(() => props.busy.sources[0]?.count ?? 1);
const mostInDecade = computed(() => Math.max(1, ...props.busy.decades.map(({ count }) => count)));
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <StatsStrip :cells="cells" />
    <div v-if="busy.square" class="shrink-0 border-b border-border bg-surface-2 px-4 py-3 text-sm">
      <h3 class="font-sans text-sm font-medium">Why so many here?</h3>
      <p class="mt-1 text-muted">
        {{ roundedShare }} of these only say which {{ distance(busy.square.sideM) }} square they are in, so they share
        its middle. They could be from anywhere inside the dashed line.
      </p>
    </div>
    <PanelTabs v-model="tab" :tabs="TABS" label="This place" id-prefix="dot-place" />
    <div
      v-if="tab === 'species'"
      id="dot-place-panel-species"
      role="tabpanel"
      aria-labelledby="dot-place-tab-species"
      class="min-h-0 flex-1 overflow-y-auto overscroll-contain"
    >
      <ul>
        <li v-for="species in busy.species" :key="species.key">
          <button type="button" class="species" @click="openAbout(species.key)">
            <span class="min-w-0 flex-1">
              <span v-if="species.commonName" class="block truncate">{{ species.commonName }}</span>
              <span class="sci-name block truncate" :class="{ 'text-muted': species.commonName }">{{
                species.scientificName
              }}</span>
            </span>
            <DotBar class="w-10 shrink-0" :count="species.records" :most="mostSpecies" />
            <span class="w-11 shrink-0 text-right text-muted tabular-nums">{{ compact(species.records) }}</span>
          </button>
        </li>
      </ul>
    </div>
    <div
      v-else
      id="dot-place-panel-sources"
      role="tabpanel"
      aria-labelledby="dot-place-tab-sources"
      class="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-3 text-sm"
    >
      <div v-for="source in busy.sources" :key="source.name" class="space-y-1.5">
        <p class="flex gap-3">
          <a
            class="min-w-0 flex-1"
            :href="`https://www.gbif.org/dataset/${source.name}`"
            target="_blank"
            rel="noopener"
            >{{ source.label ?? 'Unnamed dataset' }}</a
          >
          <span class="tabular-nums">{{ full(source.count) }}</span>
        </p>
        <DotBar :count="source.count" :most="mostFromSource" />
      </div>
      <template v-if="busy.decades.length > 1">
        <h3 class="pt-1 font-sans text-sm text-muted">Records by decade</h3>
        <ol class="decades">
          <li
            v-for="{ decade, count: decadeCount } in busy.decades"
            :key="decade"
            :title="`${decade}s: ${full(decadeCount)}`"
          >
            <span class="sr-only">{{ decade }}s: {{ full(decadeCount) }} records</span>
            <span class="bar" :style="{ height: `${(decadeCount / mostInDecade) * 100}%` }" aria-hidden="true"></span>
          </li>
        </ol>
        <p class="flex justify-between text-xs text-subtle" aria-hidden="true">
          <span>{{ busy.decades[0]!.decade }}s</span><span>{{ busy.decades.at(-1)!.decade }}s</span>
        </p>
      </template>
    </div>
    <div class="shrink-0 border-t border-border px-4 py-3 text-sm">
      <button type="button" class="row-action" @click="exploreDot">See them all in Explore</button>
    </div>
  </div>
</template>

<style scoped>
.species {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 3rem;
  padding: 0.25rem 1rem;
  font-size: 0.875rem;
  text-align: left;
}
.species:hover {
  background: var(--surface-2);
}
.species:focus-visible {
  outline-offset: -2px;
}
.decades {
  display: flex;
  align-items: stretch;
  gap: 0.1875rem;
  height: 4rem;
  margin-top: 0.5rem;
}
.decades li {
  display: flex;
  flex: 1;
  align-items: flex-end;
}
.bar {
  width: 100%;
  border-radius: 2px 2px 0 0;
  background: var(--ramp-4);
}
</style>
