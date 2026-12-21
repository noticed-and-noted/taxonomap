<script setup lang="ts">
/**
 * One species in the results list: its photo (which enlarges), names, a bar against the most
 * recorded and its count. A click opens the row on its details (the default slot), which take over its photo, and a
 * second closes it. While open, the `actions` slot sits at the end of the header, and what it opens spans the whole row, edge to edge, from under the header.
 */
import { computed, useId, type StyleValue } from 'vue';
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
  isOpen: boolean;
  /** The photo's and the name's view-transition names while the row opens or closes. */
  photoStyle?: StyleValue | undefined;
  nameStyle?: StyleValue | undefined;
}>();
const emit = defineEmits<{ toggle: []; enlarge: []; 'photo-broken': [] }>();

/** Shortest bar, as a share of the most recorded, so a rare species still shows one. */
const MIN_BAR_SHARE = 0.04;

const detailsId = useId();
const barWidth = computed(() => `${Math.max(MIN_BAR_SHARE, props.records / props.mostRecords) * 100}%`);
</script>

<template>
  <li
    class="relative rounded-md border-b-2 border-transparent bg-clip-padding hover:bg-surface-2"
    :class="{ '-mx-1.5 rounded-none bg-surface-2 px-1.5': isOpen }"
  >
    <!-- Clicks on the row's padding act as the name button's; .self leaves the buttons' own. -->
    <div class="flex cursor-pointer items-center gap-2.5 px-2.5" @click.self="emit('toggle')">
      <button
        v-if="photo && !isOpen"
        type="button"
        class="size-8 shrink-0 cursor-zoom-in overflow-hidden rounded-md bg-photo"
        :aria-label="`Enlarge photo of ${name}`"
        :style="photoStyle"
        @click="emit('enlarge')"
      >
        <ThumbImage :image="photo" size="200x" class="size-full object-cover" @broken="emit('photo-broken')" />
      </button>
      <span v-else-if="!isOpen" class="size-8 shrink-0 overflow-hidden rounded-md bg-photo" :style="photoStyle">
        <SkeletonBlock v-if="isPhotoPending" height="100%" rounded="md" aria-hidden="true" />
        <span v-else class="grid size-full place-items-center font-display text-xs text-subtle">
          {{ initials(name) }}
        </span>
      </span>

      <button
        type="button"
        class="flex h-11.5 min-w-0 flex-1 items-center gap-2.5 text-left"
        :aria-expanded="isOpen"
        :aria-controls="detailsId"
        @click="emit('toggle')"
      >
        <!-- Two lines' height (h-9) whether loading, named or scientific only, so rows never change size. -->
        <span v-if="isNamePending" class="flex h-9 min-w-0 flex-1 flex-col justify-center gap-1">
          <SkeletonBlock height="0.8rem" width="70%" label="Loading name" />
          <SkeletonBlock height="0.65rem" width="45%" aria-hidden="true" />
        </span>
        <span v-else class="flex h-9 min-w-0 flex-1 flex-col justify-center" :style="nameStyle">
          <span v-if="isCommonNamePending" class="block"><NameSkeleton /></span>
          <span v-else class="block truncate text-sm">{{ name }}</span>
          <span v-if="scientificName" class="sci-name block truncate text-xs text-subtle">{{ scientificName }}</span>
        </span>
        <!-- Phones give the bar's room to the names. -->
        <span class="h-1 w-9 shrink-0 overflow-hidden rounded-full bg-surface-3 max-sm:hidden" aria-hidden="true">
          <span class="block h-full rounded-full bg-[var(--ramp-4)]" :style="{ width: barWidth }"></span>
        </span>
        <span class="w-[2.75rem] shrink-0 text-right text-sm text-muted tabular-nums">
          {{ compact(records) }}<span class="sr-only"> records</span>
        </span>
      </button>
      <slot v-if="isOpen" name="actions" />
    </div>
    <div v-if="isOpen" :id="detailsId" class="row-details"><slot /></div>
  </li>
</template>
