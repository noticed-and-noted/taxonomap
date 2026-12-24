<script setup lang="ts">
/** Mystery Hex: the day's hexagon to find on the globe, from the animals recorded in it. */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import type { Place } from '~/lib/mystery-hex/geo';
import { loadPuzzle, puzzleNumber, type Puzzle } from '~/lib/mystery-hex/puzzles';
import { cluesShown, FOUND_WITHIN_KM, MAX_GUESSES, roundStatus } from '~/lib/mystery-hex/round';
import { $guesses, $playerRecord, addGuess, countRound, openRound } from '~/stores/mystery-hex';
import ClueList from '~/components/organisms/mystery-hex/ClueList.vue';
import GuessGlobe from '~/components/organisms/mystery-hex/GuessGlobe.vue';
import GuessList from '~/components/organisms/mystery-hex/GuessList.vue';
import RoundResult from '~/components/organisms/mystery-hex/RoundResult.vue';

const number = ref(0);
const puzzle = shallowRef<Puzzle | null>(null);
const hasFailed = ref(false);
const pin = shallowRef<Place | null>(null);
const guesses = useStore($guesses);
const record = useStore($playerRecord);

const status = computed(() => (puzzle.value ? roundStatus(guesses.value, puzzle.value.centre) : 'playing'));
const endStatus = computed(() => (status.value === 'playing' ? null : status.value));
const answer = computed(() => (endStatus.value ? puzzle.value : null));

async function openToday() {
  const today = puzzleNumber(new Date());
  if (today === number.value) return;
  try {
    const loaded = await loadPuzzle(today);
    openRound(today);
    pin.value = null;
    puzzle.value = loaded;
    number.value = today;
    hasFailed.value = false;
  } catch {
    // The puzzles are a file of their own, so a dropped connection can lose them.
    hasFailed.value = true;
  }
}

/** A tab left open overnight takes up the new day's puzzle when the viewer comes back to it. */
const onVisible = () => document.visibilityState === 'visible' && void openToday();
onMounted(() => {
  void openToday();
  document.addEventListener('visibilitychange', onVisible);
});
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisible));

function placePin(place: Place) {
  if (puzzle.value && status.value === 'playing') pin.value = place;
}

function guess() {
  if (!pin.value) return;
  addGuess(number.value, pin.value);
  pin.value = null;
  if (endStatus.value) countRound(number.value, endStatus.value);
}
</script>

<template>
  <div class="game">
    <!-- A new day starts on a fresh globe. -->
    <GuessGlobe :key="number" :pin="pin" :guesses="guesses" :answer="answer" @pick="placePin" />
    <div class="panel">
      <div class="body">
        <header>
          <h1 class="text-2xl">Mystery Hex</h1>
          <p v-if="puzzle && !endStatus" class="mt-1 text-sm text-muted">
            These animals were recorded in one hexagon, about 90 km across. Where on Earth is it?
          </p>
        </header>
        <p v-if="hasFailed" role="alert">
          Today’s puzzle didn’t load.
          <button type="button" class="font-medium text-accent underline" @click="openToday">Try again</button>
        </p>
        <template v-if="puzzle">
          <RoundResult
            v-if="endStatus"
            :number="number"
            :puzzle="puzzle"
            :guesses="guesses"
            :status="endStatus"
            :record="record"
          />
          <div aria-live="polite">
            <GuessList v-if="guesses.length" :guesses="guesses" :centre="puzzle.centre" />
          </div>
          <ClueList :clues="puzzle.clues" :shown="cluesShown(guesses, puzzle.centre)" :is-over="Boolean(endStatus)" />
          <details class="text-sm text-muted">
            <summary class="flex items-center gap-1 font-medium">
              <UiIcon name="chevron-right" class="chevron" aria-hidden="true" />How to play
            </summary>
            <ul class="mt-2 grid list-disc gap-1.5 pl-5">
              <li>Click or tap the globe to place your pin, then guess. You have {{ MAX_GUESSES }} guesses.</li>
              <li>Each miss tells you how far away the hexagon is, which way to go, and one more clue.</li>
              <li>The first animals live in many places. The last ones are found in few others.</li>
              <li>Within {{ FOUND_WITHIN_KM }} km of its middle counts as finding it.</li>
              <li>Records are from GBIF, since 1990. More records can just mean more people looking.</li>
            </ul>
          </details>
        </template>
      </div>
      <div v-if="puzzle && !endStatus" class="foot">
        <button
          type="button"
          class="w-full rounded-md bg-accent px-4 py-2.5 font-medium text-accent-contrast disabled:bg-surface-3 disabled:text-muted"
          :disabled="!pin"
          @click="guess"
        >
          {{ pin ? `Guess here (${guesses.length + 1} of ${MAX_GUESSES})` : 'Place a pin on the globe' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.game {
  display: grid;
  height: 100%;
  grid-template-columns: minmax(0, 1fr) 23rem;
}

.panel {
  display: flex;
  min-height: 0;
  flex-direction: column;
  border-left: 1px solid var(--border);
  background: var(--surface);
}

.body {
  display: grid;
  flex: 1;
  align-content: start;
  gap: 1.25rem;
  overflow-y: auto;
  padding: 1.25rem;
}

.foot {
  padding: 0.75rem 1.25rem calc(0.75rem + env(safe-area-inset-bottom));
  border-top: 1px solid var(--border);
}

/* Phones: the globe above, the clues below. */
@media (max-width: 767.98px) {
  .game {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 1.1fr);
  }

  .panel {
    border-top: 1px solid var(--border);
    border-left: 0;
  }

  .body {
    gap: 1rem;
    padding: 1rem;
  }
}
</style>
