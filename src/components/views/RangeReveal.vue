<script setup lang="ts">
/**
 * Range Reveal (client:only), a daily game: the globe shows where one unnamed species has been recorded, and the
 * player names it in six guesses. Each miss says how near it came and opens a hint. The globe is the game's own, so
 * neither the main map's filters nor its panels give the species away.
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import InlineAlert from '~/components/molecules/InlineAlert.vue';
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import WindowHeader from '~/components/molecules/WindowHeader.vue';
import GuessInput from '~/components/organisms/range-reveal/GuessInput.vue';
import GuessList from '~/components/organisms/range-reveal/GuessList.vue';
import HintList from '~/components/organisms/range-reveal/HintList.vue';
import RangeGlobe from '~/components/organisms/range-reveal/RangeGlobe.vue';
import RangeResult from '~/components/organisms/range-reveal/RangeResult.vue';
import { loadNameIndex, type NameIndex } from '~/lib/data/name-index';
import { classifyError, type NameHit, type UiErrorKind } from '~/lib/gbif';
import { CORRECT, gameStatus, judgeGuess, MAX_GUESSES, SKIPPED_TURN, type Guess } from '~/lib/range-reveal/guess';
import { openHints } from '~/lib/range-reveal/hints';
import { puzzleAt, puzzleDate } from '~/lib/range-reveal/puzzles';
import { $games, $puzzleNumber, $todayNumber, refreshToday, showPuzzle, takeTurn } from '~/stores/range-reveal';

const puzzleNumber = useStore($puzzleNumber);
const todayNumber = useStore($todayNumber);
const games = useStore($games);

const puzzle = computed(() => puzzleAt(puzzleNumber.value));
const guesses = computed<readonly Guess[]>(() => games.value.turns[puzzleNumber.value] ?? []);
const status = computed(() => gameStatus(guesses.value));
const guessesLeft = computed(() => MAX_GUESSES - guesses.value.length);
const guessedKeys = computed(() => new Set(guesses.value.map(({ key }) => key)));

/** The groups' common names, once the search's index is in. */
const names = shallowRef<NameIndex | null>(null);
const commonNameOf = (key: number) => names.value?.get(key)?.commonName;
const hints = computed(() => openHints(puzzle.value, guesses.value, commonNameOf));

/** The guess being looked up on GBIF, and the last that failed to be. */
const checking = ref<NameHit | null>(null);
const failed = ref<{ hit: NameHit; kind: UiErrorKind } | null>(null);
/** Read out after each turn. */
const announcement = ref('');

function announceTurn(guess: Guess) {
  if (guess.closeness === CORRECT) announcement.value = `${guess.name} is right.`;
  else if (status.value === 'lost') announcement.value = `That was the last guess. It was ${puzzle.value.commonName}.`;
  else announcement.value = `${guess.name}. New hint. ${guessesLeft.value} of ${MAX_GUESSES} guesses left.`;
}

/** Takes a guess; one GBIF can't look up doesn't use up a turn. */
async function submitGuess(hit: NameHit) {
  const guessedPuzzle = puzzleNumber.value;
  checking.value = hit;
  failed.value = null;
  try {
    const guess = await judgeGuess(hit, puzzle.value);
    takeTurn(guessedPuzzle, guess);
    announceTurn(guess);
  } catch (error) {
    failed.value = { hit, kind: classifyError(error) };
  } finally {
    checking.value = null;
  }
}

function skipTurn() {
  takeTurn(puzzleNumber.value, SKIPPED_TURN);
  announceTurn(SKIPPED_TURN);
}

watch(puzzleNumber, () => {
  failed.value = null;
  announcement.value = '';
});

/** A page left open overnight moves on to the new day's puzzle when it is looked at again. */
const onVisible = () => {
  if (document.visibilityState === 'visible') refreshToday();
};

onMounted(async () => {
  document.addEventListener('visibilitychange', onVisible);
  names.value = await loadNameIndex();
});
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisible));
</script>

<template>
  <div class="range-reveal">
    <h1 class="sr-only">Range Reveal, a daily species game</h1>
    <RangeGlobe class="globe" :taxon-key="puzzle.key" />

    <section class="game" aria-label="Game">
      <WindowHeader title="Range Reveal" :subtitle="[`No. ${puzzleNumber}`, puzzleDate(puzzleNumber)]">
        <template #actions>
          <QuietIconButton
            icon="chevron-left"
            label="Earlier puzzle"
            :disabled="puzzleNumber <= 1 || checking !== null"
            @click="showPuzzle(puzzleNumber - 1)"
          />
          <QuietIconButton
            icon="chevron-right"
            label="Later puzzle"
            :disabled="puzzleNumber >= todayNumber || checking !== null"
            @click="showPuzzle(puzzleNumber + 1)"
          />
        </template>
      </WindowHeader>

      <div class="body">
        <RangeResult v-if="status !== 'playing'" :key="puzzleNumber" :puzzle="puzzle" :guesses="guesses" />
        <template v-else>
          <GuessInput
            :key="puzzleNumber"
            :guessed-keys="guessedKeys"
            :is-checking="checking !== null"
            @guess="submitGuess"
          />
          <div class="flex items-center justify-between gap-3 text-sm text-muted">
            <p>
              <template v-if="guesses.length">
                {{ guessesLeft === 1 ? 'Last guess' : `${guessesLeft} guesses left` }}
              </template>
              <template v-else>
                The globe shows where one species has been recorded. Name it in {{ MAX_GUESSES }} guesses.
              </template>
            </p>
            <button
              v-if="guessesLeft > 1"
              type="button"
              class="row-action shrink-0"
              :disabled="checking !== null"
              @click="skipTurn"
            >
              Skip for a hint
            </button>
          </div>
          <InlineAlert v-if="failed" :kind="failed.kind" @retry="submitGuess(failed.hit)">
            {{ failed.hit.commonName ?? failed.hit.scientificName }} couldn’t be looked up, so it didn’t count.
          </InlineAlert>
        </template>

        <HintList v-if="hints.length && status === 'playing'" :hints="hints" :taxon-key="puzzle.key" />
        <GuessList v-if="guesses.length" :guesses="guesses" :puzzle="puzzle" :common-name-of="commonNameOf" />
      </div>
      <p class="sr-only" role="status">{{ announcement }}</p>
    </section>
  </div>
</template>

<style scoped>
/* Phones: the globe over the game, which scrolls beneath it. */
.range-reveal {
  display: grid;
  grid-template-rows: minmax(11rem, 36dvh) minmax(0, 1fr);
  height: 100%;
}

.globe {
  min-width: 0;
  min-height: 0;
}

.game {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-top: 1px solid var(--border);
  background: var(--surface);
}

.body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1rem;
  min-height: 0;
  padding: 0 1rem max(1rem, env(safe-area-inset-bottom));
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* From SIDE_PANEL_QUERY's width, and on a phone on its side: the game beside the globe, as the map's panels are. */
@media (min-width: 768px), (orientation: landscape) and (max-height: 500px) {
  .range-reveal {
    grid-template-rows: minmax(0, 1fr);
    grid-template-columns: minmax(0, 1fr) min(var(--panel-width), 50vw);
  }

  .game {
    margin: var(--header-gap) var(--edge-right) var(--header-gap) 0;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
  }
}
</style>
