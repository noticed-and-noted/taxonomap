<script setup lang="ts">
/** The note over the map: what to do next while drawing or reshaping, else how the map is getting on or what a file left out. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { draftHint, draftShape, isOpenEnded } from '~/lib/areas/draft';
import { PROBLEM_TEXT } from '~/lib/areas/model';
import { shapeText } from '~/lib/areas/words';
import { TOUCH_QUERY } from '~/lib/breakpoints';
import {
  $draft,
  $isReshaping,
  $selectedIndex,
  $shapeProblem,
  $shownItems,
  cancelDraft,
  finishDraft,
  stopReshaping,
} from '~/stores/drawn';
import { $dotsDrawMap, $dotsState, retryDots } from '~/stores/dots';
import { $gisMapStatus, $gisNotice, retryGisMaps } from '~/stores/gis';

const draft = useStore($draft);
const problem = useStore($shapeProblem);
const isReshaping = useStore($isReshaping);
const items = useStore($shownItems);
const selectedIndex = useStore($selectedIndex);
const status = useStore($gisMapStatus);
const notice = useStore($gisNotice);
const dotsState = useStore($dotsState);
const areDotsOn = useStore($dotsDrawMap);

const press = window.matchMedia(TOUCH_QUERY).matches ? 'Tap' : 'Click';

/** The note's words, the size beside them and its buttons, the main one first; null for no note. */
interface Hint {
  text: string;
  size?: string | undefined;
  actions: { label: string; isMain?: boolean; act: () => void }[];
}

/** While drawing. */
const drawingHint = computed((): Hint | null => {
  if (!draft.value) return null;
  const shape = draftShape(draft.value);
  const finish = { label: 'Finish', isMain: true, act: finishDraft };
  const cancel = { label: 'Cancel', act: cancelDraft };
  return {
    text: draftHint(draft.value, press),
    size: shape ? shapeText(shape) : undefined,
    actions: shape && isOpenEnded(draft.value.tool) ? [finish, cancel] : [cancel],
  };
});

/** While reshaping. */
const reshapingHint = computed((): Hint | null => {
  const item = selectedIndex.value === null ? undefined : items.value[selectedIndex.value];
  if (!isReshaping.value || !item) return null;
  return {
    text: 'Drag a corner, or drag inside to move it',
    size: shapeText(item.shape),
    actions: [{ label: 'Done', isMain: true, act: stopReshaping }],
  };
});

/** With nothing in hand. */
const mapHint = computed((): Hint | null => {
  if (notice.value) return { text: notice.value, actions: [{ label: 'Dismiss', act: () => $gisNotice.set(null) }] };
  if (areDotsOn.value && dotsState.value.status === 'failed') {
    return { text: 'The dots could not be loaded.', actions: [{ label: 'Try again', act: retryDots }] };
  }
  if (status.value === 'loading') return { text: 'Loading the map', actions: [] };
  if (status.value === 'ready') return null;
  return { text: 'The map could not be loaded.', actions: [{ label: 'Try again', act: retryGisMaps }] };
});

const hint = computed(() => drawingHint.value ?? reshapingHint.value ?? mapHint.value);
</script>

<template>
  <div v-if="hint" class="gis-hint pointer-events-none absolute z-1 flex justify-center">
    <div
      class="pointer-events-auto flex min-h-11 max-w-full items-center gap-2.5 rounded-md border border-border bg-surface py-1 pl-4 text-sm shadow-panel"
      :class="hint.actions.length ? 'pr-1.5' : 'pr-4'"
    >
      <p class="min-w-0" role="status">
        <span v-if="problem" class="text-danger">{{ PROBLEM_TEXT[problem] }}</span>
        <template v-else>{{ hint.text }}</template>
      </p>
      <span v-if="hint.size && !problem" class="font-medium whitespace-nowrap tabular-nums">{{ hint.size }}</span>
      <button
        v-for="{ label, isMain, act } in hint.actions"
        :key="label"
        type="button"
        class="hint-action"
        :class="{ main: isMain }"
        @click="act"
      >
        {{ label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.gis-hint {
  top: 0.75rem;
  right: calc(var(--gis-right) + 0.75rem);
  left: calc(var(--gis-left) + 0.75rem);
}
/* Phones: over the details sheet at half its height, as it is while drawing. */
@media (max-width: 767.98px) {
  .gis-hint {
    top: auto;
    right: 0.75rem;
    bottom: calc(55dvh + 0.75rem);
    left: 0.75rem;
  }
}
.hint-action {
  flex: none;
  min-height: 2.125rem;
  padding: 0 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-size: 0.8125rem;
}
.hint-action:hover {
  border-color: var(--border-strong);
}
.hint-action.main {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-contrast);
}
.hint-action.main:hover {
  border-color: var(--accent-hover);
  background: var(--accent-hover);
}
@media (max-width: 767px), (pointer: coarse) {
  .hint-action {
    min-height: 2.75rem;
  }
}
</style>
