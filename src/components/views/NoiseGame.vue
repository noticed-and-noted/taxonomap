<script setup lang="ts">
/** What On Earth Was That?: hear a real animal, guess what it was, pin where it lives. Five rounds to a game. */
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import NoiseGuess from '~/components/organisms/noise/NoiseGuess.vue';
import NoisePin from '~/components/organisms/noise/NoisePin.vue';
import NoiseResults from '~/components/organisms/noise/NoiseResults.vue';
import { useNoiseGame } from '~/composables/useNoiseGame';
import { dailyPack, parsePack, randomPack, ROUNDS } from '~/lib/noise/pack';
import { GAME_PATH, parseScoreToBeat } from '~/lib/noise/share';

const link = new URLSearchParams(window.location.search);
const linkedPack = parsePack(link.get('pack'));
const scoreToBeat = ref(linkedPack ? parseScoreToBeat(link.get('beat')) : null);

const { pack, results, round, step, answer, noises, noise, answers, isNamed, score, startPack, guess, land, advance } =
  useNoiseGame(linkedPack ?? dailyPack());

const top = useTemplateRef<HTMLElement>('top');
const roundPoints = computed(() => (step.value === 'answer' ? results.value[round.value]!.points : null));
const nextLabel = computed(() => (round.value === ROUNDS - 1 ? 'See the damage' : 'Next noise'));

/** Starts a fresh pack, whose address can be shared or reloaded. */
function playMore() {
  scoreToBeat.value = null;
  startPack(randomPack());
  window.history.replaceState(window.history.state, '', `${GAME_PATH}?pack=${pack.value}`);
}

// Each noise, and the result, starts from the top, with the keyboard and screen reader there too.
watch([pack, round, () => step.value === 'over'], async () => {
  await nextTick();
  top.value?.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
});
</script>

<template>
  <div ref="top" tabindex="-1" class="outline-none">
    <NoiseResults
      v-if="step === 'over'"
      :pack="pack"
      :noises="noises"
      :results="results"
      :score="score"
      :score-to-beat="scoreToBeat"
      @play-more="playMore"
    />
    <template v-else>
      <div class="mb-6 flex items-baseline justify-between gap-4 border-b border-border pb-2 text-sm text-muted">
        <p>Noise {{ round + 1 }} of {{ ROUNDS }}</p>
        <p class="tabular-nums">
          {{ score.toLocaleString('en') }} points<template v-if="scoreToBeat !== null">
            · {{ scoreToBeat.toLocaleString('en') }} to beat</template
          >
        </p>
      </div>
      <NoiseGuess :key="noise.slug" :noise="noise" :answers="answers" :answer="answer" @guess="guess" />
      <NoisePin
        v-if="step !== 'guess'"
        :key="noise.slug"
        :noise="noise"
        :is-named="isNamed"
        :points="roundPoints"
        @land="land"
      />
      <button v-if="step === 'answer'" type="button" class="noise-primary mt-6" @click="advance">
        {{ nextLabel }}
      </button>
    </template>
  </div>
</template>

<style>
.noise-primary,
.noise-secondary {
  min-height: 2.75rem;
  padding: 0.5rem 1.125rem;
  border: 1px solid var(--accent);
  border-radius: var(--radius);
  background: var(--accent);
  color: var(--accent-contrast);
  font-weight: 500;
  transition: background-color var(--dur-fast) var(--ease);
}
.noise-primary:enabled:hover {
  background: var(--accent-hover);
}
.noise-primary:disabled,
.noise-secondary {
  border-color: var(--border-strong);
  background: transparent;
  color: var(--text-muted);
}
.noise-secondary {
  color: var(--text);
}
.noise-secondary:hover {
  background: var(--surface-3);
}
.noise-primary:focus-visible,
.noise-secondary:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
</style>
