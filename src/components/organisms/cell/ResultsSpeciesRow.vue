<script setup lang="ts">
/**
 * One species in the results list: its photo (which enlarges), names, a bar against the most
 * recorded and its count. A click selects the row; Enter or a double-click shows it on the map.
 */
import { computed } from 'vue';
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import ThumbImage from '~/components/atoms/ThumbImage.vue';
import NameSkeleton from '~/components/molecules/NameSkeleton.vue';
import { compact, initials } from '~/lib/format';
import type { UsableImage } from '~/lib/gbif';

const props = defineProps<{
  name: string;
  /** Shown under the name when the name is a common one. */
  scientificName?: string | undefined;
  records: number;
  /** The most records any listed species has, which fills the bar. */
  mostRecords: number;
  photo?: UsableImage | undefined;
  isPhotoPending: boolean;
  isNamePending: boolean;
  isCommonNamePending: boolean;
  isSelected: boolean;
}>();
const emit = defineEmits<{ select: []; show: []; enlarge: []; 'photo-broken': [] }>();

/** Shortest bar, as a share of the most recorded, so a rare species still shows one. */
const MIN_BAR_SHARE = 0.04;

const barWidth = computed(() => `${Math.max(MIN_BAR_SHARE, props.records / props.mostRecords) * 100}%`);
</script>

<template>
  <!-- Clicks on the row's padding and the gap below it act as the name button's; .self leaves the buttons' own. -->
  <li
    class="flex cursor-pointer items-center gap-2.5 rounded-md border-b-2 border-transparent bg-clip-padding px-2.5 hover:bg-surface-2"
    :class="{ 'bg-accent-soft hover:bg-accent-soft': isSelected }"
    @click.self="emit('select')"
    @dblclick.self="emit('show')"
  >
    <button
      v-if="photo"
      type="button"
      class="size-8 shrink-0 cursor-zoom-in overflow-hidden rounded-md bg-photo"
      :aria-label="`Enlarge photo of ${name}`"
      @click="emit('enlarge')"
    >
      <ThumbImage :image="photo" size="200x" class="size-full object-cover" @broken="emit('photo-broken')" />
    </button>
    <span v-else class="size-8 shrink-0 overflow-hidden rounded-md bg-photo">
      <SkeletonBlock v-if="isPhotoPending" height="100%" rounded="md" aria-hidden="true" />
      <span v-else class="grid size-full place-items-center font-display text-xs text-subtle">
        {{ initials(name) }}
      </span>
    </span>

    <button
      type="button"
      class="flex h-11.5 min-w-0 flex-1 items-center gap-2.5 text-left"
      :aria-pressed="isSelected"
      @click="emit('select')"
      @dblclick="emit('show')"
      @keydown.enter.prevent="emit('show')"
    >
      <!-- Two lines' height (h-9) whether loading, named or scientific only, so rows never change size. -->
      <span v-if="isNamePending" class="flex h-9 min-w-0 flex-1 flex-col justify-center gap-1">
        <SkeletonBlock height="0.8rem" width="70%" label="Loading name" />
        <SkeletonBlock height="0.65rem" width="45%" aria-hidden="true" />
      </span>
      <span v-else class="flex h-9 min-w-0 flex-1 flex-col justify-center">
        <span v-if="isCommonNamePending" class="block"><NameSkeleton /></span>
        <span v-else class="block truncate text-sm">{{ name }}</span>
        <span v-if="scientificName" class="sci-name block truncate text-xs text-subtle">{{ scientificName }}</span>
      </span>
      <span class="h-1 w-9 shrink-0 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
        <span class="block h-full rounded-full bg-[var(--ramp-4)]" :style="{ width: barWidth }"></span>
      </span>
      <span class="w-[2.75rem] shrink-0 text-right text-sm text-muted tabular-nums">
        {{ compact(records) }}<span class="sr-only"> records</span>
      </span>
    </button>
  </li>
</template>
