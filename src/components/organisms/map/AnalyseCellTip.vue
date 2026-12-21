<script setup lang="ts">
/**
 * Analyse's pinned cell tip: the cell's country, its records and change since the step before, a sparkline of its
 * records over the months or years, its top sources or recorders (a quiet inline switch), and a way into Explore.
 * Mount it once per pinned cell: it loads that cell's details as it opens.
 */
import { computed } from 'vue';
import LegendAction from '~/components/atoms/LegendAction.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import CellSparkline from '~/components/molecules/CellSparkline.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import RecordChange from '~/components/molecules/RecordChange.vue';
import SkeletonLine from '~/components/molecules/SkeletonLine.vue';
import { cellListKind, useAnalyseCell, type CellListKind } from '~/composables/useAnalyseCell';
import type { CellChange } from '~/lib/analyse/cellChange';
import { compact } from '~/lib/format';
import { $analyseMonth, $analyseYear } from '~/stores/analyse';

const { wkt, cellId, text, change, isInSheet } = defineProps<{
  /** The cell's geometry. */
  wkt: string;
  /** Spread's id for the cell; its geometry in Migration. */
  cellId: string;
  /** Its records (or share), as the hover tip says them; empty while a new step's count loads. */
  text: string;
  change: CellChange | null;
  /** Shown in Analyse's phone sheet, whose title bar and back button stand in for its own country and close. */
  isInSheet?: boolean;
}>();

const emit = defineEmits<{ explore: []; close: [] }>();

const LIST_KINDS: readonly CellListKind[] = ['sources', 'recorders'];

const { loading, error, country, total, lists, series } = useAnalyseCell(wkt, cellId);

/** Skeletons only while the tip first opens; on a new step the last step's details stay until the new ones arrive. */
const isFirstLoad = computed(() => loading.value && !series.value);

const rows = computed(() => lists.value[cellListKind.value]);

/** Moves the whole map to a bar's year or month; this tip stays open and follows it. */
function showStep(index: number) {
  if (series.value?.unit === 'year') $analyseYear.set(Number(series.value.labels[index]));
  else $analyseMonth.set(index + 1);
}

/** A row's bar: its share of the cell's records. */
const barWidth = (count: number) => `${total.value ? (count / total.value) * 100 : 0}%`;
</script>

<template>
  <div class="text-xs" role="dialog" aria-label="Cell details">
    <div v-if="!isInSheet" class="flex h-11 items-center gap-2 border-b border-border pr-1.5 pl-4">
      <SkeletonLine v-if="isFirstLoad" width="6rem" class="grow" />
      <p v-else class="grow truncate font-display text-base">{{ country ?? 'Unknown country' }}</p>
      <QuietIconButton icon="close" label="Close" @click="emit('close')" />
    </div>

    <div class="px-4 py-3">
      <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span v-if="text" class="text-sm font-medium tabular-nums">{{ text }}</span>
        <SkeletonLine v-else width="6rem" />
        <RecordChange v-if="change" v-bind="change" />
      </p>

      <p v-if="error" class="mt-3 text-muted">Details are unavailable right now.</p>
      <template v-else>
        <div class="mt-3">
          <p class="text-subtle">Records by {{ series?.unit ?? 'month' }}</p>
          <CellSparkline
            v-if="series"
            class="mt-1"
            :values="series.values"
            :labels="series.labels"
            :selected="series.selected"
            :unit="series.unit"
            is-pickable
            @pick="showStep"
          />
          <SkeletonLine v-else width="100%" class="mt-1 h-14" />
        </div>

        <div class="mt-3">
          <p class="text-subtle">
            Top
            <!-- A native select laid over the word: the system menu, keyboard and screen readers come with it. -->
            <label class="list-switch relative inline-flex items-center gap-0.5 text-muted hover:text-text">
              {{ cellListKind }}
              <UiIcon name="chevron-down" size="0.875em" aria-hidden="true" />
              <select
                v-model="cellListKind"
                class="absolute inset-0 cursor-pointer opacity-0"
                aria-label="List the cell's top sources or recorders"
              >
                <option v-for="kind in LIST_KINDS" :key="kind" :value="kind">{{ kind }}</option>
              </select>
            </label>
          </p>
          <template v-if="isFirstLoad">
            <SkeletonLine v-for="row in 3" :key="row" width="100%" class="mt-1" />
          </template>
          <p v-else-if="!rows.length" class="mt-1 text-muted">None named.</p>
          <ul v-else class="mt-1 space-y-1">
            <li v-for="row in rows" :key="row.name" class="flex items-center gap-1.5">
              <span class="w-[45%] truncate" :title="row.name">{{ row.name }}</span>
              <span class="h-1.5 grow overflow-hidden rounded-full bg-surface-2">
                <span class="block h-full bg-[var(--ramp-4)]" :style="{ width: barWidth(row.count) }"></span>
              </span>
              <span class="w-10 text-right tabular-nums">{{ compact(row.count) }}</span>
            </li>
          </ul>
        </div>
      </template>
    </div>

    <!-- In the sheet the button sits in the body; floating, it has a foot of its own. -->
    <div
      class="flex items-center"
      :class="isInSheet ? 'px-4 pt-1 pb-4' : 'border-t border-border bg-surface-2 px-2 py-1.5'"
    >
      <LegendAction @click="emit('explore')">View in Explore</LegendAction>
    </div>
  </div>
</template>

<style scoped>
.list-switch:has(select:focus-visible) {
  outline: 2px solid var(--focus);
  outline-offset: 1px;
  border-radius: 1px;
}

/* A bigger hit area on phones, without moving the word. */
@media (max-width: 639px) {
  .list-switch select {
    inset: -0.75rem -0.5rem;
  }
}
</style>
