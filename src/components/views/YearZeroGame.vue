<script setup lang="ts">
/**
 * Year Zero, the daily game: watch a species spread across a map with no dates on it, then guess the year it stopped
 * on. Three species a day, the same for everyone. The day's rounds come from lib/year-zero, progress from its store.
 */
import { useStore } from '@nanostores/vue';
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue';
import YearZeroAnswer from '~/components/organisms/year-zero/YearZeroAnswer.vue';
import YearZeroGuess from '~/components/organisms/year-zero/YearZeroGuess.vue';
import YearZeroMap from '~/components/organisms/year-zero/YearZeroMap.vue';
import YearZeroResult from '~/components/organisms/year-zero/YearZeroResult.vue';
import { useSpreadReel } from '~/composables/useSpreadReel';
import { countUpTo, loadSpread, type SpreadCell } from '~/lib/year-zero/cells';
import { gameNumber, ROUNDS_PER_DAY, roundsFor } from '~/lib/year-zero/daily';
import { FIRST_GUESS_YEAR, LAST_YEAR } from '~/lib/year-zero/puzzles';
import { CLUE_COST } from '~/lib/year-zero/scoring';
import { $yearZero, currentStreak, openGame, playRound, takeClue } from '~/stores/year-zero';

type Phase = 'ready' | 'watching' | 'guessing' | 'answer' | 'result';

const MIDDLE_YEAR = Math.round((FIRST_GUESS_YEAR + LAST_YEAR) / 2);

const game = gameNumber(new Date());
const rounds = roundsFor(game);
openGame(game);

const progress = useStore($yearZero);
const phase = ref<Phase>(progress.value.rounds.length === ROUNDS_PER_DAY ? 'result' : 'ready');
/** The round on screen, which stays on the last one played until the player moves on. */
const roundIndex = ref(Math.min(progress.value.rounds.length, ROUNDS_PER_DAY - 1));
const guess = ref(MIDDLE_YEAR);
const cells = shallowRef<readonly SpreadCell[]>([]);
const hasFailed = ref(false);
const isMapReady = ref(false);
const panel = ref<HTMLElement>();
const { year, isPlaying, play, show } = useSpreadReel(() => isMapReady.value);

const round = computed(() => rounds[roundIndex.value]!);
const playedRound = computed(() => progress.value.rounds[roundIndex.value]);
const startYear = computed(() => Math.min(...cells.value.map((cell) => cell.firstYear)));
const reached = computed(() => countUpTo(cells.value, year.value));
const canPlay = computed(() => isMapReady.value && cells.value.length > 0);
/** The dates show only once the guess is in. */
const isDated = computed(() => phase.value === 'answer' || phase.value === 'result');
const mapLabel = computed(
  () => `Where the ${round.value.puzzle.commonName} had been recorded, ${round.value.puzzle.place}`,
);

/** Loads the round's cells and shows its first year, or, once played, where it had got to. */
async function loadRound() {
  hasFailed.value = false;
  cells.value = [];
  try {
    cells.value = await loadSpread(round.value.puzzle.id);
    show(phase.value === 'result' ? LAST_YEAR : startYear.value);
  } catch {
    hasFailed.value = true;
  }
}

/** Moves the keyboard and screen reader to the panel's new heading or words. */
async function focusPanel() {
  await nextTick();
  panel.value?.focus();
}

/** Plays the spread up to the year to guess. */
function watchSpread() {
  phase.value = 'watching';
  play(startYear.value, round.value.stopYear, () => {
    phase.value = 'guessing';
    void focusPanel();
  });
}

/** Takes the guess, then lets the spread run on to today. */
function submitGuess() {
  playRound(guess.value, round.value.stopYear);
  phase.value = 'answer';
  play(round.value.stopYear, LAST_YEAR);
  void focusPanel();
}

/** Goes on to the next species, or the day's result. */
function goOn() {
  if (roundIndex.value === ROUNDS_PER_DAY - 1) {
    phase.value = 'result';
  } else {
    roundIndex.value++;
    guess.value = MIDDLE_YEAR;
    phase.value = 'ready';
    void loadRound();
  }
  void focusPanel();
}

onMounted(loadRound);
</script>

<template>
  <div class="year-zero">
    <div class="map-box">
      <YearZeroMap
        v-model:is-ready="isMapReady"
        :box="round.puzzle.box"
        :cells="cells"
        :year="year"
        :label="mapLabel"
      />
      <p v-if="cells.length" class="year-tag tabular-nums">
        <span class="font-display text-2xl">{{ isDated ? year : '????' }}</span>
        <span class="text-xs text-muted">{{ reached.toLocaleString() }} hexagons reached</span>
      </p>
    </div>

    <section ref="panel" class="panel" tabindex="-1" aria-label="The game">
      <YearZeroResult
        v-if="phase === 'result'"
        :game="game"
        :rounds="rounds"
        :played="progress.rounds"
        :streak="currentStreak(progress)"
        :best-points="progress.bestPoints"
      />
      <template v-else>
        <p class="text-xs text-subtle">Species {{ roundIndex + 1 }} of {{ ROUNDS_PER_DAY }}</p>
        <h2 class="mt-1 font-display text-2xl">{{ round.puzzle.commonName }}</h2>
        <p class="text-sm text-muted">
          <span class="sci-name">{{ round.puzzle.scientificName }}</span> {{ round.puzzle.place }}
        </p>

        <div v-if="hasFailed" class="mt-4" role="alert">
          <p>This species didn’t load.</p>
          <button type="button" class="quiet-button mt-2" @click="loadRound">Try again</button>
        </div>
        <YearZeroAnswer
          v-else-if="phase === 'answer' && playedRound"
          class="mt-4"
          :round="round"
          :played="playedRound"
          :is-last="roundIndex === ROUNDS_PER_DAY - 1"
          @next="goOn"
        />
        <template v-else>
          <p class="mt-4 text-sm">
            {{
              phase === 'ready'
                ? 'Each step is one year. The film stops partway, and you say when.'
                : 'Light hexagons are new that year. Dark ones came earlier.'
            }}
          </p>
          <YearZeroGuess v-if="phase === 'guessing'" v-model="guess" class="mt-4" @submit="submitGuess" />
          <button
            v-if="phase === 'ready'"
            type="button"
            class="mt-4 min-h-11 w-full rounded-md bg-accent px-4 font-medium text-accent-contrast disabled:opacity-50"
            :disabled="!canPlay"
            @click="watchSpread"
          >
            {{ canPlay ? 'Play the spread' : 'Loading…' }}
          </button>
          <div v-if="phase === 'guessing'" class="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" class="quiet-button" @click="watchSpread">Watch again</button>
            <button v-if="!progress.hasClue" type="button" class="quiet-button" @click="takeClue">
              Clue (costs {{ CLUE_COST }} points)
            </button>
          </div>
          <p v-if="progress.hasClue && phase !== 'ready'" class="mt-3 text-sm" role="status">
            Clue: the film starts in the {{ Math.floor(startYear / 10) * 10 }}s.
          </p>
          <p v-if="isPlaying" class="mt-4 text-sm text-muted">Playing…</p>
        </template>
      </template>
    </section>
  </div>
</template>

<style scoped>
.year-zero {
  display: grid;
  gap: 1rem;
}

.map-box {
  position: relative;
  height: clamp(18rem, 48dvh, 40rem);
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
}

.year-tag {
  position: absolute;
  top: 0.5rem;
  left: 0.5rem;
  display: grid;
  padding: 0.375rem 0.75rem;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.panel {
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
}

.panel:focus {
  outline: none;
}

.quiet-button {
  min-height: 2.75rem;
  padding: 0 0.75rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius);
  font-size: 0.875rem;
}

.quiet-button:hover {
  background: var(--surface-2);
}

@media (min-width: 768px) {
  .year-zero {
    grid-template-columns: minmax(0, 1fr) 21rem;
    align-items: stretch;
  }

  .map-box {
    height: clamp(26rem, 68dvh, 46rem);
  }
}
</style>
