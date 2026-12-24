/** The state of a Closer Cousin run: the question being asked, the answer picked and the streak so far. */
import { computed, ref } from 'vue';
import { newSeed, readChallenge, roundsFor, type Challenge } from '~/lib/closer-cousin/run';
import type { SpeciesId } from '~/lib/closer-cousin/species';
import { recordStreak } from '~/stores/closer-cousin';

/** asking: waiting for a pick; right and wrong: showing the answer; finished: every question answered. */
export type RunStatus = 'asking' | 'right' | 'wrong' | 'finished';

/**
 * Starts a run, the one in the page's link if it carries a challenge.
 * @param search The page's query string.
 */
export function useCousinRun(search: string) {
  const challenge = ref<Challenge | null>(readChallenge(search));
  const seed = ref(challenge.value?.seed ?? newSeed());
  const rounds = computed(() => roundsFor(seed.value));
  const roundIndex = ref(0);
  const round = computed(() => rounds.value[roundIndex.value]!);
  const streak = ref(0);
  const picked = ref<SpeciesId | null>(null);
  const status = ref<RunStatus>('asking');

  /** Answers the question; ignored once it has been answered. */
  function pick(choice: SpeciesId) {
    if (status.value !== 'asking') return;
    const isRight = choice === round.value.closer;
    picked.value = choice;
    if (isRight) streak.value++;
    status.value = isRight ? 'right' : 'wrong';
    recordStreak(streak.value);
  }

  /** Moves on from a right answer. */
  function goOn() {
    if (status.value !== 'right') return;
    if (roundIndex.value === rounds.value.length - 1) {
      status.value = 'finished';
      return;
    }
    roundIndex.value++;
    picked.value = null;
    status.value = 'asking';
  }

  /** Starts a fresh run, with new questions and no challenge. */
  function restart() {
    challenge.value = null;
    seed.value = newSeed();
    roundIndex.value = 0;
    streak.value = 0;
    picked.value = null;
    status.value = 'asking';
  }

  return { challenge, seed, round, streak, picked, status, pick, goOn, restart };
}
