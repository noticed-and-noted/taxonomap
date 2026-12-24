/** Rewild's state: the valley on the table, the run so far, the species being looked at and any valley being visited. */
import { computed, ref, shallowRef, type Ref } from 'vue';
import { loadWildlife } from '~/lib/rewild/data';
import { isOver, newGame, play, replay, wait, type Game, type Table } from '~/lib/rewild/game';
import { readVisit, tidyName, type SavedRun } from '~/lib/rewild/link';
import { hash } from '~/lib/rewild/random';
import { legacyOf } from '~/lib/rewild/score';
import type { ValleyId, Wildlife } from '~/lib/rewild/types';
import { VALLEYS, valleyOf } from '~/lib/rewild/valleys';
import { loadBestScores, recordScore, savedRun, saveRun } from '~/stores/rewild';

/** The most years that pass at once when nothing happens. */
const LONGEST_RUN = 5;

/** Today's luck: the same for everyone who plays on the same date. */
export const todaysSeed = (now = new Date()): number =>
  hash('rewild', now.getFullYear(), now.getMonth() + 1, now.getDate());

/** Loads each valley's species once it is looked at; a slower load never replaces a later pick. */
function useValley() {
  const valleyId = ref<ValleyId>(VALLEYS[0]!.id);
  const loaded = shallowRef<{ id: ValleyId; wildlife: Wildlife } | null>(null);
  const hasFailed = ref(false);
  const wildlife = computed(() => (loaded.value?.id === valleyId.value ? loaded.value.wildlife : null));
  const table = computed((): Table | null =>
    wildlife.value ? { valley: valleyOf(valleyId.value), cast: wildlife.value.species } : null,
  );

  async function pickValley(id: ValleyId): Promise<void> {
    valleyId.value = id;
    hasFailed.value = false;
    try {
      const found = await loadWildlife(id);
      if (valleyId.value === id) loaded.value = { id, wildlife: found };
    } catch {
      // Offline or a bad deploy: the page offers to try again.
      if (valleyId.value === id) hasFailed.value = true;
    }
  }
  return { valleyId, wildlife, table, hasFailed, pickValley };
}

/** The run on the table: the moves made in it, the species being looked at, and what it left behind. */
function useRun(valleyId: Ref<ValleyId>, table: Ref<Table | null>) {
  const game = shallowRef<Game | null>(null);
  /** Whether the valley on show was grown by somebody else. */
  const isVisit = ref(false);
  const selected = ref<number | null>(null);
  const legacy = computed(() =>
    game.value && table.value && isOver(game.value) ? legacyOf(game.value, table.value) : null,
  );
  const runOf = ({ seed, name, moves }: Game): SavedRun => ({ valley: valleyId.value, seed, name, moves });

  function show(next: Game | null, isSomebodyElses = false): void {
    game.value = next;
    isVisit.value = isSomebodyElses;
    selected.value = null;
  }

  /** Makes a move if it is allowed, and says whether it was. */
  function make(move: string): boolean {
    const next = game.value && table.value && play(game.value, table.value, move);
    if (!next) return false;
    game.value = next;
    if (legacy.value) {
      selected.value = null;
      recordScore(valleyId.value, legacy.value.score);
    }
    saveRun(legacy.value ? null : runOf(next));
    return true;
  }

  /** Lets years pass until something happens that the keeper should hear about. */
  function letRun(): void {
    for (let passed = 0; passed < LONGEST_RUN; passed++) {
      if (!make(wait())) return;
      const { news, year, choice } = game.value!;
      if (choice || news.some((item) => item.year === year && item.kind !== 'common')) return;
    }
  }

  return { game, isVisit, selected, legacy, runOf, show, make, letRun };
}

/** One player's game of Rewild. */
export function useRewild() {
  const valley = useValley();
  const { valleyId, table, hasFailed, pickValley } = valley;
  const run = useRun(valleyId, table);
  const unfinished = shallowRef<SavedRun | null>(null);
  const isLinkBroken = ref(false);

  function start(name: string, seed: number): void {
    unfinished.value = null;
    const game = newGame(table.value!, seed, tidyName(name) || 'Somebody');
    run.show(game);
    saveRun(run.runOf(game));
  }

  /** Replays a saved or shared run, or gives null if it can't have been played. */
  async function restore({ valley: id, seed, name, moves }: SavedRun): Promise<Game | null> {
    await pickValley(id);
    return table.value && replay(table.value, seed, name, moves);
  }

  async function resume(): Promise<void> {
    const restored = await restore(unfinished.value!);
    if (restored) run.show(restored);
    else if (!hasFailed.value) unfinished.value = null;
  }

  /** Reads what the browser and the link hold: a valley to visit, or one to go back to. */
  async function open(linkHash: string): Promise<void> {
    loadBestScores();
    unfinished.value = savedRun();
    const visit = readVisit(linkHash);
    isLinkBroken.value = !visit && linkHash.length > 1;
    if (!visit) return pickValley(unfinished.value?.valley ?? valleyId.value);
    const visited = await restore(visit);
    if (visited && isOver(visited)) run.show(visited, true);
    else isLinkBroken.value = !hasFailed.value;
  }

  /** Back to choosing a valley; a run that hasn't ended can be picked up again. */
  function leave(): void {
    run.show(null);
    unfinished.value = savedRun();
  }

  return { ...valley, ...run, unfinished, isLinkBroken, start, resume, open, leave };
}
