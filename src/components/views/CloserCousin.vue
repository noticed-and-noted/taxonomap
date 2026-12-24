<script setup lang="ts">
/** Closer Cousin: which of two living things is the third's closer relative? One wrong answer ends the run. */
import { useStore } from '@nanostores/vue';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import DotTag from '~/components/atoms/DotTag.vue';
import CousinChoice from '~/components/organisms/closer-cousin/CousinChoice.vue';
import CousinCredits from '~/components/organisms/closer-cousin/CousinCredits.vue';
import CousinPhoto from '~/components/organisms/closer-cousin/CousinPhoto.vue';
import CousinRunEnd from '~/components/organisms/closer-cousin/CousinRunEnd.vue';
import CousinTree from '~/components/organisms/closer-cousin/CousinTree.vue';
import { useCousinRun } from '~/composables/useCousinRun';
import { GAME_PATH } from '~/lib/closer-cousin/run';
import { speciesOf } from '~/lib/closer-cousin/species';
import { answerSentence, questionTitle } from '~/lib/closer-cousin/words';
import { $bestStreak } from '~/stores/closer-cousin';

/** The key that picks each choice, in order. */
const CHOICE_KEYS = ['1', '2'];
const DIFFICULTY_LABELS = { 'warm-up': 'Warm-up', tricky: 'Tricky', brutal: 'Brutal' } as const;

const { challenge, seed, round, streak, picked, status, pick, goOn, restart } = useCousinRun(window.location.search);
const best = useStore($bestStreak);

const isAnswered = computed(() => picked.value !== null);
const isOver = computed(() => status.value === 'wrong' || status.value === 'finished');
const verdict = computed(() => {
  if (status.value === 'finished') return 'That’s every question. You know your family.';
  return status.value === 'right' ? 'Right!' : 'Not this time.';
});

const nextButton = ref<HTMLButtonElement>();
const heading = ref<HTMLElement>();

// Keyboard and screen reader users carry on where the game does: to Next once a question is answered, and back up to
// the question after it.
watch(status, async (next) => {
  await nextTick();
  if (next === 'right') nextButton.value?.focus();
  if (next === 'asking') heading.value?.focus();
});

function playAgain() {
  // The link's run is over: a reload should start a new one too.
  history.replaceState(history.state, '', GAME_PATH);
  restart();
}

function pickByKey(event: KeyboardEvent) {
  const isTyping = event.target instanceof HTMLInputElement;
  if (isTyping || event.ctrlKey || event.metaKey || event.altKey) return;
  const choice = round.value.choices[CHOICE_KEYS.indexOf(event.key)];
  if (choice) pick(choice);
}

onMounted(() => window.addEventListener('keydown', pickByKey));
onBeforeUnmount(() => window.removeEventListener('keydown', pickByKey));
</script>

<template>
  <div class="closer-cousin">
    <div class="flex items-center gap-3 text-sm text-muted">
      <DotTag>{{ DIFFICULTY_LABELS[round.difficulty] }}</DotTag>
      <span class="ml-auto tabular-nums"
        >Streak <strong class="text-text">{{ streak }}</strong></span
      >
      <span class="tabular-nums"
        >Best <strong class="text-text">{{ best }}</strong></span
      >
    </div>

    <p v-if="challenge && streak === 0 && !isAnswered" class="challenge">
      A friend got <strong>{{ challenge.streakToBeat }} in a row</strong> on these questions. Can you beat that?
    </p>

    <div class="subject">
      <CousinPhoto :id="round.subject" class="subject-photo" />
      <div class="min-w-0">
        <h2 ref="heading" tabindex="-1" class="font-display text-2xl text-balance sm:text-3xl">
          {{ questionTitle(round) }}
        </h2>
        <p class="sci-name mt-1 text-muted">{{ speciesOf(round.subject).scientificName }}</p>
      </div>
    </div>

    <div class="choices">
      <CousinChoice
        v-for="(id, index) in round.choices"
        :id="id"
        :key="id"
        :is-answered="isAnswered"
        :is-closer="id === round.closer"
        :is-picked="id === picked"
        :shortcut="CHOICE_KEYS[index]!"
        @pick="pick(id)"
      />
    </div>

    <CousinCredits :ids="[round.subject, ...round.choices]" />

    <CousinRunEnd
      v-if="isOver"
      :run="{ seed, streak, round, isLost: status === 'wrong' }"
      :streak-to-beat="challenge?.streakToBeat ?? null"
      :best="best"
      @restart="playAgain"
    />

    <section v-if="isAnswered" class="answer" aria-label="The answer">
      <div role="status">
        <p class="font-display text-xl">{{ verdict }}</p>
        <p class="mt-1">
          {{ answerSentence(round) }} <span class="text-muted">{{ round.note }}</span>
        </p>
      </div>
      <button
        v-if="status === 'right'"
        ref="nextButton"
        type="button"
        class="next bg-accent font-medium text-accent-contrast"
        @click="goOn"
      >
        Next
      </button>
      <CousinTree :question="round" />
    </section>
  </div>
</template>

<style scoped>
.closer-cousin {
  display: grid;
  gap: 1rem;
}

.challenge {
  padding: 0.625rem 0.875rem;
  border-radius: var(--radius);
  background: var(--accent-soft);
}

.subject {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.subject h2:focus-visible {
  outline: none;
}

.subject-photo {
  flex: none;
  width: clamp(7rem, 30vw, 11rem);
  height: clamp(7rem, 30vw, 11rem);
  border-radius: var(--radius-lg);
}

.choices {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
}

.answer {
  display: grid;
  gap: 1rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
}

.next {
  min-height: 2.75rem;
  border-radius: var(--radius);
}
</style>
