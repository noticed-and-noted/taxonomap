/** A game of What On Earth Was That?: five rounds, each a guess at the noise and then a pin on the globe. */
import { computed, ref, shallowRef } from 'vue';
import { answersFor, dailyPack, packNoises, ROUNDS } from '~/lib/noise/pack';
import { NAME_POINTS, pinPoints } from '~/lib/noise/score';
import type { RoundResult } from '~/lib/noise/types';
import { $lastDaily, rememberDaily } from '~/stores/noise';

/** Where a round has got to: guessing the noise, pinning where it lives, reading the answer; or the game is over. */
export type NoiseStep = 'guess' | 'pin' | 'answer' | 'over';

/** Today's result when the pack is today's and already played, so a reload shows it rather than a second go. */
function playedToday(pack: string): RoundResult[] | null {
  const last = $lastDaily.get();
  return pack === dailyPack() && last?.pack === pack ? last.results : null;
}

/** Keeps the result of today's game; any other pack is just for fun. */
function rememberIfToday(pack: string, results: RoundResult[]) {
  if (pack === dailyPack()) rememberDaily(pack, results);
}

/** What a game starts with, before its pack is dealt. */
const createState = () => ({
  pack: ref(''),
  results: shallowRef<RoundResult[]>([]),
  round: ref(0),
  step: ref<NoiseStep>('guess'),
  answer: ref<string | null>(null),
});

/** What follows from the state: the pack's noises, the round's own, how the guess went and the points so far. */
function useReadout({ pack, results, round, answer }: ReturnType<typeof createState>) {
  const noises = computed(() => packNoises(pack.value));
  const noise = computed(() => noises.value[round.value]!);
  const answers = computed(() => answersFor(noise.value, pack.value));
  const isNamed = computed(() => answer.value === noise.value.name);
  const score = computed(() => results.value.reduce((total, result) => total + result.points, 0));
  return { noises, noise, answers, isNamed, score };
}

/**
 * The state of a game and the moves that change it.
 * @param firstPack The code of the pack to open on.
 */
export function useNoiseGame(firstPack: string) {
  const state = createState();
  const readout = useReadout(state);
  const { pack, results, round, step, answer } = state;

  /** Opens a round of the pack in play. */
  function openRound(index: number) {
    round.value = index;
    answer.value = null;
    step.value = 'guess';
  }

  function startPack(code: string) {
    const played = playedToday(code);
    pack.value = code;
    results.value = played ?? [];
    openRound(0);
    if (played) step.value = 'over';
  }

  /** Takes the player's answer to the noise. */
  function guess(name: string) {
    if (step.value !== 'guess') return;
    answer.value = name;
    step.value = 'pin';
  }

  /** Scores the round once the pin has landed; null when there was no pin to score. */
  function land(distanceKm: number | null) {
    if (step.value !== 'pin') return;
    const isNamed = readout.isNamed.value;
    const points = (isNamed ? NAME_POINTS : 0) + pinPoints(distanceKm);
    results.value = [...results.value, { slug: readout.noise.value.slug, isNamed, distanceKm, points }];
    step.value = 'answer';
  }

  /** Goes on to the next noise, or to the result after the last. */
  function advance() {
    if (step.value !== 'answer') return;
    if (round.value < ROUNDS - 1) return openRound(round.value + 1);
    step.value = 'over';
    rememberIfToday(pack.value, results.value);
  }

  startPack(firstPack);
  return { ...state, ...readout, startPack, guess, land, advance };
}
