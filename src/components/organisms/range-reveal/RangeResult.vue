<script setup lang="ts">
/** The end of a game: the species with its photo and its page on the map, the result to share, and the player's figures. */
import { useStore } from '@nanostores/vue';
import { computed, onMounted, ref } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import StatsStrip from '~/components/molecules/StatsStrip.vue';
import { TOUCH_QUERY } from '~/lib/breakpoints';
import { compact, pluralise } from '~/lib/format';
import { gameStatus, type Guess } from '~/lib/range-reveal/guess';
import type { Puzzle } from '~/lib/range-reveal/puzzles';
import { resultText } from '~/lib/range-reveal/result';
import { aboutPath } from '~/lib/species/links';
import { $playerStats, $puzzleNumber, $todayNumber } from '~/stores/range-reveal';
import SpeciesPhoto from './SpeciesPhoto.vue';

const props = defineProps<{ puzzle: Puzzle; guesses: readonly Guess[] }>();

const stats = useStore($playerStats);
const puzzleNumber = useStore($puzzleNumber);
const todayNumber = useStore($todayNumber);

const isWon = computed(() => gameStatus(props.guesses) === 'won');
const verdict = computed(() => {
  if (!isWon.value) return 'Not this time. It was';
  return props.guesses.length === 1 ? 'Solved in one guess' : `Solved in ${props.guesses.length} guesses`;
});
const statCells = computed(() => [
  { label: 'Played', value: String(stats.value.finished), loadingLabel: 'Played' },
  { label: 'Solved', value: String(stats.value.solved), loadingLabel: 'Solved' },
  { label: 'Streak', value: `${stats.value.streak} ${pluralise(stats.value.streak, 'day')}`, loadingLabel: 'Streak' },
]);

const heading = ref<HTMLElement>();
const shareNote = ref('');

/** The result, linking to this same puzzle. */
function shareableResult(): string {
  const link = new URL(window.location.pathname, window.location.origin);
  link.searchParams.set('puzzle', String(puzzleNumber.value));
  return resultText(puzzleNumber.value, props.guesses, link.href);
}

/** Opens a phone's share sheet; elsewhere, or if it is refused, copies the result. */
async function shareResult() {
  const text = shareableResult();
  if (window.matchMedia(TOUCH_QUERY).matches && 'share' in navigator) {
    try {
      await navigator.share({ text });
      return;
    } catch (error) {
      // Closing the sheet rejects with AbortError: the player changed their mind.
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    shareNote.value = 'Result copied. It doesn’t name the species.';
  } catch {
    shareNote.value = 'Couldn’t copy the result';
  }
}

// The guess box has just gone, so the keyboard's place moves to what replaced it.
onMounted(() => heading.value?.focus({ preventScroll: true }));
</script>

<template>
  <div class="-mx-4">
    <SpeciesPhoto class="photo" :taxon-key="puzzle.key" :alt="puzzle.commonName" />
    <div class="px-4 py-3">
      <p class="text-sm text-muted">{{ verdict }}</p>
      <h2 ref="heading" tabindex="-1" class="text-2xl outline-none">{{ puzzle.commonName }}</h2>
      <p class="text-sm text-muted">
        <span class="sci-name">{{ puzzle.scientificName }}</span> · {{ compact(puzzle.records) }} mapped records
      </p>
      <div class="mt-3 flex flex-wrap gap-2">
        <button type="button" class="tour-btn primary" @click="shareResult"><UiIcon name="share" />Share result</button>
        <a class="tour-btn" :href="aboutPath(puzzle.key)"><UiIcon name="globe" />Explore on the map</a>
      </div>
      <p class="mt-2 text-xs text-subtle" role="status">{{ shareNote }}</p>
    </div>
    <StatsStrip :cells="statCells" is-thin class="border-t" />
    <p class="px-4 pt-3 text-sm text-muted">
      {{
        puzzleNumber === todayNumber
          ? 'A new species arrives at midnight. Earlier ones are behind the arrow above.'
          : 'This was an earlier puzzle, so it doesn’t change your streak.'
      }}
    </p>
  </div>
</template>

<style scoped>
.photo {
  max-height: 14rem;
  width: 100%;
  border-radius: 0;
}
</style>
