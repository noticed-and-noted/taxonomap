<script setup lang="ts" generic="Species extends ListedSpecies">
/**
 * One of a picked hexagon's species lists: a heading, and its species in a box of a few rows' height that scrolls,
 * adding more near its end. The `end` slot holds a control at the heading's right, `note` a line under the list, and
 * `detail` what a row says at its right. It gives out the keys of the rows in view, for details that need a request
 * each.
 */
import { computed, nextTick, ref, watch } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import ListSkeleton from '~/components/molecules/ListSkeleton.vue';
import SpeciesRows from '~/components/organisms/cell/SpeciesRows.vue';
import { useRowDetails } from '~/composables/useRowDetails';
import { useRowsInView } from '~/composables/useRowsInView';
import { useScrollFade } from '~/composables/useScrollFade';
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

const SKELETON_ROWS = 4;
/** Rows added at a time, as a list can hold thousands. */
const PAGE_ROWS = 20;
/** How near the end of the box scrolling adds more, in pixels: about four rows. */
const NEAR_END = 200;

const shownCount = ref(PAGE_ROWS);
const rows = ref<SpeciesRow[]>([]);
const scroller = ref<HTMLElement>();
const list = ref<InstanceType<typeof SpeciesRows>>();
const { fadeTop, fadeBottom, update: updateFades } = useScrollFade(scroller);

const shownSpecies = computed(() => (props.species ?? []).slice(0, shownCount.value));
const byKey = computed(() => new Map(shownSpecies.value.map((species) => [species.key, species])));
const inView = useRowsInView(
  () => rows.value,
  () => list.value?.$el as HTMLElement | undefined,
);

watch(
  () => props.species,
  () => (shownCount.value = PAGE_ROWS),
  { flush: 'sync' },
);
watch(
  shownSpecies,
  async (species) => {
    const named = await namedRows(species);
    // Another list may have come while the names loaded.
    if (species === shownSpecies.value) rows.value = named;
  },
  { immediate: true },
);
watch([rows, scroller], () => void nextTick(updateFades));
watch(inView, (keys) => emit('shown', [...keys]));

/** Adds more rows as the end of those listed nears, once the last ones added are in. */
function onScroll() {
  updateFades();
  const { scrollTop, clientHeight, scrollHeight } = scroller.value!;
  const isNearEnd = scrollTop + clientHeight > scrollHeight - NEAR_END;
  const hasMore = shownCount.value < (props.species?.length ?? 0);
  if (isNearEnd && hasMore && rows.value.length === shownCount.value) shownCount.value += PAGE_ROWS;
}

const details = useRowDetails({
  rows: () => rows.value,
  dataset: () => props.species,
  inView,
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
    <ListSkeleton
      v-else-if="!species || (species.length && !rows.length)"
      :rows="SKELETON_ROWS"
      label="Loading species"
    />
    <p v-else-if="!species.length" class="px-2.5 pb-1 text-sm text-muted">{{ emptyText }}</p>
    <!-- Four and a half rows, so the half row shows there is more. At its ends the panel scrolls on. -->
    <div
      v-else
      ref="scroller"
      class="fade-list max-h-54 overflow-y-auto"
      :class="{ 'fade-top': fadeTop, 'fade-bottom': fadeBottom }"
      @scroll.passive="onScroll"
    >
      <SpeciesRows ref="list" :rows="rows" :details="details" :label="title">
        <template #detail="{ row }">
          <span class="shrink-0 text-right text-xs text-muted tabular-nums">
            <slot v-if="byKey.has(row.key)" name="detail" :species="byKey.get(row.key)!" />
          </span>
        </template>
      </SpeciesRows>
    </div>
    <p v-if="$slots.note && species?.length" class="px-2.5 pt-2 text-xs leading-relaxed text-subtle">
      <slot name="note" />
    </p>
  </section>
</template>
