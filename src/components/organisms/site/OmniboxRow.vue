<script setup lang="ts">
/**
 * One row of the header search's list. In the idle list (`isInset`) rows stand in from the panel's edge: modes and
 * pages one line tall, recent searches as tall as they need for two. Elsewhere they run edge to edge.
 */
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import OmniboxDestination from './OmniboxDestination.vue';
import type { OmniboxListOption } from './omniboxOptions';
import OmniboxResult from './OmniboxResult.vue';

const { option, isActive, isInset } = defineProps<{
  option: OmniboxListOption;
  isActive: boolean;
  isInset: boolean;
}>();

const emit = defineEmits<{ pick: [pointerType: string]; highlight: [] }>();

/** One-line rows grow to a 44 px target on phones and touch screens. */
const TOUCH_HEIGHT = 'max-sm:min-h-11 pointer-coarse:min-h-11';

/** Set on pointerdown: Safari's click events don't say whether a finger or a mouse made them. */
let lastPointerType = '';

const isCurrent = computed(() => option.kind === 'destination' && option.isCurrent);

/** The row's height and inset, by the list it is in. */
const shape = computed(() => {
  if (!isInset) return `min-h-9 py-1.5 pl-5 pr-4 ${option.kind === 'destination' ? TOUCH_HEIGHT : ''}`;
  return option.kind === 'destination'
    ? `min-h-8 rounded-[var(--radius)] px-2.5 ${TOUCH_HEIGHT}`
    : 'min-h-12 rounded-[var(--radius)] px-2.5 py-1 max-sm:min-h-13';
});
</script>

<template>
  <!-- Hover highlights for mice only: iOS treats a tap whose mousemove changes the page as a hover, and holds back the click. -->
  <li
    role="option"
    :aria-selected="isActive"
    class="row flex cursor-pointer items-center gap-3 text-sm aria-selected:bg-surface-2"
    :class="[shape, { 'is-current': isCurrent }]"
    @mousedown.prevent
    @pointerdown="lastPointerType = $event.pointerType"
    @click="emit('pick', lastPointerType)"
    @pointermove="$event.pointerType === 'mouse' && emit('highlight')"
  >
    <OmniboxDestination v-if="option.kind === 'destination'" :option="option" />
    <template v-else>
      <UiIcon
        v-if="option.isRecent"
        :name="option.kind === 'place' ? 'map-pin' : 'leaf'"
        size="1rem"
        class="text-subtle"
      />
      <OmniboxResult :option="option" />
    </template>
  </li>
</template>

<style scoped>
.row.is-current {
  background: var(--accent-soft);
}

/* The tint stays while the row is highlighted, so a hairline marks the highlight. */
.row.is-current[aria-selected='true'] {
  box-shadow: inset 0 0 0 1px var(--accent);
}
</style>
