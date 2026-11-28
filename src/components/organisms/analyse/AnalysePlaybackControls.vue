<script setup lang="ts">
/** Play or pause, then back and on a step, for Analyse's timeline (see useAnalysePlayback). */
import UiIcon from '~/components/atoms/UiIcon.vue';
import type { AnalysePlayback } from '~/composables/useAnalysePlayback';

defineProps<{ playback: AnalysePlayback }>();
</script>

<template>
  <div class="flex items-center gap-2">
    <button
      type="button"
      class="grid size-11 place-items-center rounded-md bg-accent text-accent-contrast"
      :aria-label="playback.isPlaying.value ? 'Pause' : 'Play'"
      @click="playback.toggle"
    >
      <UiIcon :name="playback.isPlaying.value ? 'pause' : 'play'" class="size-5" />
    </button>
    <button
      type="button"
      class="step-button grid size-10 place-items-center rounded-md border border-border hover:bg-surface-2"
      :aria-label="`Previous ${playback.unit.value}`"
      @click="playback.step(-1)"
    >
      <UiIcon name="chevron-left" />
    </button>
    <button
      type="button"
      class="step-button grid size-10 place-items-center rounded-md border border-border hover:bg-surface-2"
      :aria-label="`Next ${playback.unit.value}`"
      @click="playback.step(1)"
    >
      <UiIcon name="chevron-right" />
    </button>
  </div>
</template>

<style scoped>
@media (pointer: coarse) {
  .step-button {
    width: 2.75rem;
    height: 2.75rem;
  }
}
</style>
