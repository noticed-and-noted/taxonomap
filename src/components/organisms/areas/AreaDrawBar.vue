<script setup lang="ts">
/**
 * The bar over the map while an area is drawn: what to do next, how big it is so far, and undo, finish and cancel. The
 * keyboard draws too: arrows move the map under the crosshair and Enter drops a corner there.
 */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { TOUCH_QUERY } from '~/lib/breakpoints';
import { draftHint, draftShape } from '~/lib/areas/draft';
import { measureShape, PROBLEM_TEXT } from '~/lib/areas/model';
import { sizeText } from '~/lib/areas/words';
import { $draft, $draftProblem, cancelDraft, finishDraft, undoDraft } from '~/stores/areas';

const draft = useStore($draft);
const problem = useStore($draftProblem);

const press = window.matchMedia(TOUCH_QUERY).matches ? 'Tap' : 'Click';
const hint = computed(() => draft.value && draftHint(draft.value, press));
const hasPlaces = computed(() => Boolean(draft.value?.places.length));
/** The shape so far; only a polygon has one before its last click. */
const shape = computed(() => draft.value && draftShape(draft.value));
</script>

<template>
  <div v-if="draft" class="draw-bar pointer-events-none absolute z-1 flex justify-center">
    <div
      role="group"
      aria-label="Drawing an area"
      class="pointer-events-auto flex max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-border bg-surface p-1.5 pl-3 text-sm shadow-panel"
    >
      <p class="min-w-0" role="status">
        <span v-if="problem" class="text-danger">{{ PROBLEM_TEXT[problem] }}</span>
        <template v-else>
          {{ hint }}
          <span v-if="shape" class="text-subtle tabular-nums"> · {{ sizeText(measureShape(shape).km2) }}</span>
        </template>
      </p>
      <div class="ml-auto flex gap-1.5 text-[0.8125rem]">
        <button type="button" class="row-action" :aria-disabled="!hasPlaces" @click="undoDraft">Undo</button>
        <button v-if="shape" type="button" class="row-action" @click="finishDraft">
          <UiIcon name="check" />Finish
        </button>
        <button type="button" class="row-action" @click="cancelDraft">Cancel</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Phones: over the bottom bar. Wider: clear of the legend dock, and of the zoom buttons and an open side panel. */
.draw-bar {
  right: var(--header-gap);
  bottom: calc(var(--phone-bar-top) + 0.5rem);
  left: var(--header-gap);
}

@media (min-width: 768px) {
  .draw-bar {
    right: 4.5rem;
    bottom: 0.75rem;
    left: 19.5rem;
  }

  :global(.explorer-overlay:has(.bottom-dock.stashed) .draw-bar) {
    left: 4.5rem;
  }

  :global(.explorer-overlay:has(.side-panel:not(.collapsed, .slide-leave-active)) .draw-bar) {
    right: calc(var(--panel-width) + 4.5rem);
  }
}

/* No room between the legend and the panel, so the bar goes above the legend. */
@media (min-width: 768px) and (max-width: 1099.98px) {
  :global(.explorer-overlay .draw-bar) {
    bottom: auto;
    top: 0.75rem;
    left: 4.5rem;
  }
}
</style>
