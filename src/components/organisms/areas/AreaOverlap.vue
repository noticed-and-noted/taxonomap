<script setup lang="ts">
/**
 * Which species the selected area shares with another: how many in both and in only one, and the most recorded of
 * each. With more than two areas a menu picks the other.
 */
import { useStore } from '@nanostores/vue';
import { computed, ref, shallowRef, watch } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import PanelTabs, { type PanelTab } from '~/components/atoms/PanelTabs.vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import ChoiceMenu from '~/components/molecules/ChoiceMenu.vue';
import { useLatestLoad } from '~/composables/useLatestLoad';
import { speciesOverlap, type SpeciesOverlap } from '~/lib/areas/compare';
import type { AreaSpecies } from '~/lib/areas/data';
import { namedSpecies } from '~/lib/areas/names';
import { compact, full, percent } from '~/lib/format';
import { MAX_FACET_SPECIES } from '~/lib/gbif';
import type { SpeciesRow } from '~/lib/species/groups';
import { aboutPath } from '~/lib/species/links';
import { $areas, $selectedAreaIndex } from '~/stores/areas';

type Part = 'both' | 'onlyFirst' | 'onlySecond';

const props = defineProps<{
  /** Each area's species, in the areas' order; null while they load. */
  lists: readonly (AreaSpecies | null)[];
}>();

/** The species listed for each part; the counts say how many there are in all. */
const LISTED_SPECIES = 10;

const areas = useStore($areas);
const selectedIndex = useStore($selectedAreaIndex);

/** The areas there are to compare the selected one with. */
const others = computed(() =>
  areas.value
    .map((area, index) => ({ value: index, label: area.name }))
    .filter(({ value }) => value !== selectedIndex.value),
);
const pickedOther = ref(-1);
const otherIndex = computed({
  get: () =>
    others.value.some(({ value }) => value === pickedOther.value) ? pickedOther.value : others.value[0]!.value,
  set: (index: number) => (pickedOther.value = index),
});
const firstName = computed(() => areas.value[selectedIndex.value]!.name);
const secondName = computed(() => areas.value[otherIndex.value]!.name);

const pair = computed(() => [props.lists[selectedIndex.value], props.lists[otherIndex.value]] as const);
const overlap = computed((): SpeciesOverlap | null => {
  const [first, second] = pair.value;
  return first && second ? speciesOverlap(first.counts, second.counts) : null;
});
const isCutShort = computed(() => pair.value.some((list) => list && !list.isWhole));

const part = ref<Part>('both');
const tabs = computed((): PanelTab<Part>[] => [
  { value: 'both', label: 'In both', count: overlap.value?.both.length ?? null },
  { value: 'onlyFirst', label: `Only ${firstName.value}`, count: overlap.value?.onlyFirst.length ?? null },
  { value: 'onlySecond', label: `Only ${secondName.value}`, count: overlap.value?.onlySecond.length ?? null },
]);

const rows = shallowRef<SpeciesRow[]>([]);
const { loading, run } = useLatestLoad();
watch(
  [overlap, part],
  () => {
    rows.value = [];
    const listed = overlap.value?.[part.value].slice(0, LISTED_SPECIES);
    if (!listed) return;
    void run(async (signal) => {
      const named = await namedSpecies(listed, signal);
      if (!signal.aborted) rows.value = named;
    });
  },
  { immediate: true },
);
</script>

<template>
  <section aria-label="Shared species">
    <ListSection title="Shared species" heading-tag="h3">
      <template v-if="others.length > 1" #detail>
        <ChoiceMenu
          v-model="otherIndex"
          :label="`Compare ${firstName} with ${secondName}`"
          :text="secondName"
          heading="Compare with"
          :choices="others"
        />
      </template>
    </ListSection>
    <p class="px-2 text-sm text-muted" role="status">
      <template v-if="overlap">
        {{ firstName }} and {{ secondName }} share {{ full(overlap.both.length) }} species,
        {{ percent(overlap.similarity) }} of {{ isCutShort ? 'those compared' : 'all those recorded in either' }}.
      </template>
      <SkeletonBlock v-else height="1rem" width="80%" label="Comparing species" />
    </p>
    <p v-if="isCutShort" class="mt-1 px-2 text-xs text-subtle">
      Compared on each area’s {{ full(MAX_FACET_SPECIES) }} most recorded species.
    </p>

    <PanelTabs v-model="part" class="mt-2" :tabs="tabs" label="Species in" id-prefix="overlap" />
    <div :id="`overlap-panel-${part}`" role="tabpanel" :aria-labelledby="`overlap-tab-${part}`">
      <div v-if="!overlap || loading" class="flex flex-col gap-2 p-2">
        <SkeletonBlock height="1.25rem" label="Loading species" />
        <SkeletonBlock v-for="row in 3" :key="row" height="1.25rem" aria-hidden="true" />
      </div>
      <p v-else-if="!rows.length" class="p-2 text-sm text-muted">None.</p>
      <ul v-else>
        <li v-for="row in rows" :key="row.key">
          <a :href="aboutPath(row.key)" class="species-row">
            <span class="min-w-0 flex-1 truncate">
              {{ row.commonName }}
              <span class="sci-name" :class="{ 'text-subtle': row.commonName }">{{ row.scientificName }}</span>
            </span>
            <span class="text-muted tabular-nums">{{ compact(row.records) }}<span class="sr-only"> records</span></span>
          </a>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.species-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 2.25rem;
  padding: 0 0.5rem;
  border-radius: var(--radius);
  font-size: 0.8125rem;
}

@media (hover: hover) {
  .species-row:hover {
    background: var(--surface-2);
  }
}

@media (max-width: 767px) {
  .species-row {
    min-height: 2.75rem;
  }
}
</style>
