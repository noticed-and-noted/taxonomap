<script setup lang="ts">
/** A finished valley's 100 years, to play back or drag through. */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import { LAST_YEAR } from '~/lib/rewild/game';

const props = defineProps<{ last: number }>();
const year = defineModel<number>({ required: true });

const YEAR_MS = 180;
const isPlaying = ref(false);
let timer: ReturnType<typeof setInterval> | undefined;

function pause(): void {
  clearInterval(timer);
  isPlaying.value = false;
}

function play(): void {
  if (year.value >= props.last) year.value = 0;
  isPlaying.value = true;
  timer = setInterval(() => {
    year.value += 1;
    if (year.value >= props.last) pause();
  }, YEAR_MS);
}

/** Opens on the 50 years after the keeper left, unless motion is unwelcome. */
onMounted(() => {
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) play();
});
onBeforeUnmount(pause);

const words = computed(() => (year.value > LAST_YEAR ? `${year.value - LAST_YEAR} years alone` : 'Looked after'));
</script>

<template>
  <div class="timeline">
    <QuietIconButton
      :icon="isPlaying ? 'pause' : 'play'"
      :label="isPlaying ? 'Pause' : 'Play the years'"
      @click="isPlaying ? pause() : play()"
    />
    <input
      v-model.number="year"
      type="range"
      min="0"
      :max="last"
      aria-label="Year"
      :aria-valuetext="`Year ${year}`"
      @pointerdown="pause"
      @keydown="pause"
    />
    <p class="tabular-nums">
      Year {{ year }}<span class="block text-xs text-muted">{{ words }}</span>
    </p>
  </div>
</template>

<style scoped>
.timeline {
  position: absolute;
  inset: auto 0.75rem 0.75rem;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  max-width: 34rem;
  margin-inline: auto;
  padding: 0.25rem 0.75rem 0.25rem 0.25rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  font-size: 0.875rem;
  line-height: 1.2;
}

input {
  flex: 1;
  min-width: 0;
  accent-color: var(--accent);
}

p {
  width: 6rem;
}
</style>
