<script setup lang="ts">
/** The richness explorer: estimated species, or coverage, for any species group on a map of baked hexes. */
import { computed, onMounted, ref, shallowRef } from 'vue';
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import SuggestPicker, { type Suggestion } from '~/components/molecules/SuggestPicker.vue';
import RichnessLegend from '~/components/organisms/richness/RichnessLegend.vue';
import RichnessMap, { type ShownHexes } from '~/components/organisms/richness/RichnessMap.vue';
import { loadSnapshot } from '~/lib/data/load';
import { loadGroups, type GroupIndex, type GroupTable } from '~/lib/richness/groupMaps';
import { englishNames, nameOf, searchGroups, type EnglishNames } from '~/lib/richness/groupSearch';
import type { Measure } from '~/lib/richness/view';

const MEASURES = [
  { value: 'richness', label: 'Richness' },
  { value: 'coverage', label: 'Coverage' },
] as const;
const ALL_LIFE = 0;

const data = shallowRef<{ index: GroupIndex; table: GroupTable; names: EnglishNames }>();
const group = ref(ALL_LIFE);
const measure = ref<Measure>('richness');
const shown = ref<ShownHexes>();
const status = ref('Loading…');

const chosen = computed(() => data.value && nameOf(data.value.table, data.value.names, group.value));
const snapshotMonth = computed(() =>
  new Date(data.value?.index.snapshot ?? 0).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
);

/** Shows a picked group. Leaving the box closes its list, which would cover the group's name. */
function pick({ key }: Suggestion) {
  group.value = Number(key);
  (document.activeElement as HTMLElement | null)?.blur();
}

async function search(text: string): Promise<Suggestion[]> {
  if (!data.value) return [];
  const found = searchGroups(data.value.table, data.value.names, text);
  return found.map(({ group: place, title, detail, species }) => ({
    key: String(place),
    title,
    detail,
    count: species,
  }));
}

onMounted(async () => {
  try {
    const [groups, tree] = await Promise.all([loadGroups(), loadSnapshot('tree')]);
    data.value = { ...groups, names: englishNames(tree) };
  } catch {
    // Whatever stopped it, a missing file or a lost connection, the reader can only try again.
    status.value = 'The richness maps couldn’t be loaded. Reload the page to try again.';
  }
});
</script>

<template>
  <main id="main" tabindex="-1" class="richness-page">
    <RichnessMap
      v-if="data"
      :index="data.index"
      :group="group"
      :peaks="data.table.peaks"
      :measure="measure"
      @show="shown = $event"
      @status="status = $event"
    />

    <section class="card controls" aria-label="Species group">
      <p class="text-xs text-subtle">
        <a href="/" class="underline hover:text-text">Taxonomap</a> · Experimental prototype
      </p>
      <h1 class="font-display text-xl">Species richness</h1>
      <div class="mt-2 grid gap-2 text-sm">
        <SuggestPicker
          label="Species group"
          plural="species groups"
          counted="species"
          :selected="[]"
          :max="1"
          :search="search"
          @pick="pick"
        />
        <p v-if="chosen" data-testid="richness-group">
          {{ chosen.title }}
          <span class="block text-xs text-subtle">
            <template v-if="chosen.detail">{{ chosen.detail }} · </template>
            {{ chosen.species.toLocaleString('en') }} species with records
          </span>
        </p>
        <SegmentedControl v-model="measure" legend="Colour by" :options="MEASURES" />
      </div>
    </section>

    <section class="card legend" aria-label="Legend">
      <RichnessLegend v-if="shown" :measure="measure" :shown="shown" />
      <p role="status" class="text-xs text-subtle" :class="{ 'mt-2': shown && status }">{{ status }}</p>
      <p v-if="data" class="mt-2 text-xs text-subtle">
        GBIF records from 1990 to {{ snapshotMonth }}. Estimates are experimental, and tested on birds, plants and moths
        only.
      </p>
    </section>
  </main>
</template>

<style scoped>
.richness-page {
  position: relative;
  height: 100dvh;
  overflow: clip;
}
.card {
  position: absolute;
  left: var(--edge-left);
  width: min(18rem, 100vw - var(--edge-left) - var(--edge-right));
  padding: 0.75rem 1rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.controls {
  top: var(--header-gap);
  /* Its suggestions open over the legend. */
  z-index: 1;
}
.legend {
  bottom: max(0.75rem, env(safe-area-inset-bottom));
}
/* Clear of the zoom buttons. */
@media (max-width: 639.98px) {
  .legend {
    width: calc(100vw - var(--edge-left) - var(--edge-right) - 3.5rem);
  }
}
</style>
