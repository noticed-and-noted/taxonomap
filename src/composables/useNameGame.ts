import { computed, onScopeDispose, ref, shallowRef } from 'vue';

import type { UsableImage } from '~/lib/gbif';
import {
  dailyCards,
  puzzleNumber,
  secondsAllowed,
  suddenDeathCards,
  type GameMode,
  type NameCard,
  type Outcome,
} from '~/lib/real-or-ridiculous/game';
import { namePhotos, PHOTO_BATCH } from '~/lib/real-or-ridiculous/photos';
import { loadProgress, saveProgress, withOutcomes } from '~/lib/real-or-ridiculous/progress';

import { useCountdown } from './useCountdown';

/** What is on screen: the way in, a name to judge, the truth about it, or how the game went. */
export type GamePhase = 'intro' | 'question' | 'reveal' | 'result';

/** Photos of the names coming up, loaded a batch at a time as the game reaches them. */
function useNamePhotos() {
  const photos = shallowRef<ReadonlyMap<string, UsableImage>>(new Map());
  const abort = new AbortController();
  onScopeDispose(() => abort.abort());

  /** Names asked for so far, whether or not they had a photo. */
  const asked = new Set<string>();

  /** Loads the photos from `position` on, unless the name there was in a batch already asked for. */
  async function loadFrom(cards: readonly NameCard[], position: number) {
    if (asked.has(cards[position]!.name)) return;
    const batch = cards.slice(position, position + PHOTO_BATCH);
    for (const { name } of batch) asked.add(name);
    const found = await namePhotos(batch, abort.signal);
    photos.value = new Map([...photos.value, ...found]);
  }

  return { photos, loadFrom };
}

/** Where the player is in the names dealt. */
function useDeal() {
  const phase = ref<GamePhase>('intro');
  const mode = ref<GameMode>('daily');
  const cards = shallowRef<NameCard[]>([]);
  const outcomes = ref<Outcome[]>([]);

  /** The name on screen; once it is answered, its outcome is the last one. */
  const position = computed(() => outcomes.value.length - (phase.value === 'question' ? 0 : 1));
  const card = computed(() => cards.value[position.value]);
  const secondsForName = computed(() => secondsAllowed(mode.value, position.value));
  const isOver = computed(() => {
    const isOutOfNames = outcomes.value.length === cards.value.length;
    const isSuddenDeath = mode.value === 'sudden-death' && outcomes.value.length > 0;
    return isOutOfNames || (isSuddenDeath && outcomes.value.at(-1) !== 'right');
  });

  return { phase, mode, cards, outcomes, card, secondsForName, isOver };
}

/**
 * A game of Real or Ridiculous, from the way in to the result.
 * @param isTimed Whether names run out of time; read as each name comes up.
 */
export function useNameGame(isTimed: () => boolean) {
  const deal = useDeal();
  const { phase, mode, cards, outcomes, card, secondsForName, isOver } = deal;
  const progress = ref(loadProgress(puzzleNumber(new Date())));
  /** The best run before this game, to tell when it is beaten. */
  const bestBefore = ref(progress.value.best);
  const { photos, loadFrom } = useNamePhotos();
  const clock = useCountdown(() => settle('late'));

  function settle(outcome: Outcome) {
    clock.stop();
    outcomes.value = [...outcomes.value, outcome];
    phase.value = 'reveal';
    progress.value = withOutcomes(progress.value, mode.value, outcomes.value);
    saveProgress(progress.value);
  }

  /** Puts up the next name, or the result when there is none. */
  function goOn() {
    phase.value = isOver.value ? 'result' : 'question';
    if (isOver.value) return;
    void loadFrom(cards.value, outcomes.value.length);
    if (isTimed()) clock.start(secondsForName.value);
  }

  /** Starts a game, or picks today's ten up where it was left. */
  function play(chosenMode: GameMode) {
    mode.value = chosenMode;
    progress.value = loadProgress(puzzleNumber(new Date()));
    bestBefore.value = progress.value.best;
    const { puzzle, outcomes: answered } = progress.value;
    const isDaily = chosenMode === 'daily';
    cards.value = isDaily ? dailyCards(puzzle) : suddenDeathCards(puzzle);
    outcomes.value = isDaily ? answered : [];
    goOn();
  }

  function answer(saysReal: boolean) {
    if (phase.value === 'question') settle(saysReal === card.value!.isReal ? 'right' : 'wrong');
  }

  return { ...deal, progress, bestBefore, photos, secondsLeft: clock.secondsLeft, play, answer, goOn };
}
