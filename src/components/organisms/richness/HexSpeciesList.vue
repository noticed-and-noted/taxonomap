<script setup lang="ts" generic="Species extends ListedSpecies">
/**
 * One of a picked hexagon's species lists: a heading, its first few species, and a button for more. The `end` slot holds a
 * control at the heading's right, `note` a line under the list, and `detail` what a row says at its right. It
 * gives out the keys of the rows that show, for details that need a request each.
 */
import { computed, ref, watch } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import ListSkeleton from '~/components/molecules/ListSkeleton.vue';
import SpeciesRows from '~/components/organisms/cell/SpeciesRows.vue';
import { useRowDetails } from '~/composables/useRowDetails';
import { full } from '~/lib/format';
import type { UiErrorKind } from '~/lib/gbif';
import { namedRows, type SpeciesRow } from '~/lib/species/groups';
import type { ListedSpecies } from '~/lib/stats/speciesLists';

const props = defineProps<{
  title: string;
  /** Undefined while it loads. */
  species: readonly Species[] | undefined;
  error: UiErrorKind | null;
  isTooLarge: boolean;
  /** Shown when the list is empty. */
  emptyText: string;
}>();
const emit = defineEmits<{ retry: []; shown: [keys: number[]] }>();
defineSlots<{ end?: () => unknown; note?: () => unknown; detail: (props: { species: Species }) => unknown }>();

const FIRST_ROWS = 3;
const MORE_ROWS = 20;

const shownCount = ref(FIRST_ROWS);
const rows = ref<SpeciesRow[]>([]);
const shownSpecies = computed(() => (props.species ?? []).slice(0, shownCount.value));
const byKey = computed(() => new Map(shownSpecies.value.map((species) => [species.key, species])));
const left = computed(() => (props.species?.length ?? 0) - shownCount.value);
/** Only a few rows show at a time, so all of them are looked up. */
const shownKeys = computed(() => new Set(rows.value.map(({ key }) => key)));

watch(
  () => props.species,
  () => (shownCount.value = FIRST_ROWS),
  { flush: 'sync' },
);
watch(
  shownSpecies,
  async (species) => {
    const named = await namedRows(species);
    // Another list may have come while the names loaded.
    if (species !== shownSpecies.value) return;
    rows.value = named;
    emit(
      'shown',
      named.map(({ key }) => key),
    );
  },
  { immediate: true },
);

const details = useRowDetails({
  rows: () => rows.value,
  dataset: () => props.species,
  inView: shownKeys,
  needAllNames: () => false,
});
</script>

<template>
  <section class="px-1.5 pb-2">
    <!-- Lined up with the rows, whose photos sit 10px in. -->
    <div class="flex items-center justify-between gap-2 px-0.5">
      <ListSection :title="title" heading-tag="h3" class="flex-1">
        <template v-if="species?.length" #detail>{{ full(species.length) }} species</template>
      </ListSection>
      <div v-if="$slots.end" class="mt-1.5"><slot name="end" /></div>
    </div>

    <InlineAlert v-if="error" class="mx-2.5" :kind="error" @retry="emit('retry')">
      {{
        error === 'unavailable' ? 'GBIF is busy right now, so this could not be listed.' : 'This could not be listed.'
      }}
    </InlineAlert>
    <p v-else-if="isTooLarge" class="px-2.5 pb-1 text-sm text-muted">
      There are too many species here to compare. Pick a smaller species group, or a smaller hexagon size and then a
      hexagon on the map.
    </p>
    <ListSkeleton v-else-if="!species || (species.length && !rows.length)" :rows="FIRST_ROWS" label="Loading species" />
    <p v-else-if="!species.length" class="px-2.5 pb-1 text-sm text-muted">{{ emptyText }}</p>
    <template v-else>
      <SpeciesRows :rows="rows" :details="details" :label="title">
        <template #detail="{ row }">
          <span class="shrink-0 text-right text-xs text-muted tabular-nums">
            <slot v-if="byKey.has(row.key)" name="detail" :species="byKey.get(row.key)!" />
          </span>
        </template>
      </SpeciesRows>
      <button
        v-if="left > 0"
        type="button"
        class="mx-2.5 mt-1 w-[calc(100%-1.25rem)] rounded-md border border-border py-1.5 text-sm text-muted hover:border-accent hover:text-text max-md:min-h-11"
        @click="shownCount += MORE_ROWS"
      >
        Show {{ Math.min(left, MORE_ROWS) }} more<span class="sr-only"> of {{ title }}</span>
      </button>
    </template>
    <p v-if="$slots.note && species?.length" class="px-2.5 pt-2 text-xs leading-relaxed text-subtle">
      <slot name="note" />
    </p>
  </section>
</template>
