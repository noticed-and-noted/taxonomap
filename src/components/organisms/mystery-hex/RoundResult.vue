<script setup lang="ts">
/** How a round ended: the place, a result to share, the hexagon in Explore and the viewer's record. */
import { computed, ref } from 'vue';
import type { Place } from '~/lib/mystery-hex/geo';
import { exploreHexPath, type Puzzle } from '~/lib/mystery-hex/puzzles';
import { shareText, type RoundStatus } from '~/lib/mystery-hex/round';
import type { PlayerRecord } from '~/stores/mystery-hex';

const props = defineProps<{
  number: number;
  puzzle: Puzzle;
  guesses: readonly Place[];
  status: Exclude<RoundStatus, 'playing'>;
  record: PlayerRecord;
}>();

const text = computed(() =>
  shareText(props.number, props.guesses, props.puzzle.centre, `${location.origin}${location.pathname}`),
);
const copyNote = ref('');

async function copyResult() {
  try {
    await navigator.clipboard.writeText(text.value);
    copyNote.value = 'Copied. Paste it wherever you like.';
  } catch {
    // The browser refused the clipboard, so the text shows for copying by hand.
    copyNote.value = text.value;
  }
}

const figures = computed(() => [
  { label: 'Played', value: props.record.played },
  { label: 'Found', value: props.record.found },
  { label: 'In a row', value: props.record.streak },
]);
</script>

<template>
  <section aria-label="Result">
    <p class="text-sm text-muted">{{ status === 'found' ? 'You found it' : 'Not this time. It was' }}</p>
    <h2 class="text-2xl">{{ puzzle.name }}</h2>
    <p class="text-muted">{{ puzzle.region }}</p>
    <div class="mt-4 grid grid-cols-2 gap-2 text-sm">
      <button
        type="button"
        class="rounded-md bg-accent px-3 py-2.5 font-medium text-accent-contrast"
        @click="copyResult"
      >
        Copy result
      </button>
      <a
        :href="exploreHexPath(puzzle)"
        class="rounded-md border border-border-strong px-3 py-2.5 text-center font-medium hover:bg-surface-2"
      >
        Explore this hexagon
      </a>
    </div>
    <p class="mt-2 text-sm whitespace-pre-line text-muted" role="status">{{ copyNote }}</p>
    <dl class="mt-2 grid grid-cols-3 border-y border-border py-3 text-center">
      <div v-for="figure in figures" :key="figure.label" class="flex flex-col-reverse">
        <dt class="text-xs text-subtle">{{ figure.label }}</dt>
        <dd class="font-display text-xl tabular-nums">{{ figure.value }}</dd>
      </div>
    </dl>
    <p class="mt-3 text-sm text-muted">There’s a new hexagon tomorrow.</p>
  </section>
</template>
