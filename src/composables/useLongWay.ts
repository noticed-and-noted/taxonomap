/** The Long Way's state: who is travelling, the run so far, the cell being looked at and any rival's run. */
import { computed, ref, shallowRef, type ShallowRef } from 'vue';
import { advise } from '~/lib/long-way/advice';
import { loadWildlife, loadWorld } from '~/lib/long-way/data';
import { decide, learn, newGame, setOff, spendStop, travel, type Table } from '~/lib/long-way/game';
import { JOURNEYS, journeyOf } from '~/lib/long-way/journeys';
import { readRace, tidyName, type Ghost } from '~/lib/long-way/link';
import { hash } from '~/lib/long-way/random';
import { scoreOf } from '~/lib/long-way/score';
import { tripsFrom, type Trip } from '~/lib/long-way/travel';
import type { Game, GiftId, JourneyId } from '~/lib/long-way/types';
import { loadJournal, recordRun, savedRun, saveRun } from '~/stores/long-way';

const NO_TRIPS: ReadonlyMap<number, Trip> = new Map();

/** Today's weather: the same for everyone who plays on the same date. */
export const todaysSeed = (now = new Date()): number =>
  hash('long-way', now.getFullYear(), now.getMonth() + 1, now.getDate());

/** Loads each journey's table once it is looked at; a slower load never replaces a later pick. */
function useTable() {
  const table = shallowRef<Table | null>(null);
  const hasFailed = ref(false);
  let wanted: JourneyId;
  async function choose(id: JourneyId): Promise<void> {
    wanted = id;
    hasFailed.value = false;
    if (table.value?.journey.id === id) return;
    try {
      const [world, wildlife] = await Promise.all([loadWorld(), loadWildlife(id)]);
      if (wanted === id) table.value = { journey: journeyOf(id), world, wildlife };
    } catch {
      // Offline or a bad deploy: the page offers to try again.
      if (wanted === id) hasFailed.value = true;
    }
  }
  return { table, hasFailed, choose };
}

type Step = (game: Game, table: Table) => Game;

/** The run on the table: the cell being looked at, where it can go, and each choice that moves it on. */
function useRun(table: ShallowRef<Table | null>) {
  const game = shallowRef<Game | null>(null);
  const selected = ref<number | null>(null);
  const isRoaming = computed(() => game.value?.phase === 'roam' && table.value?.journey.id === game.value.journey);
  const trips = computed(() =>
    isRoaming.value ? tripsFrom(game.value!, table.value!.journey, table.value!.world) : NO_TRIPS,
  );
  const advice = computed(() => (isRoaming.value ? advise(game.value!, table.value!, trips.value) : []));
  const trip = computed(() => (selected.value === null ? undefined : trips.value.get(selected.value)));

  function show(next: Game | null): void {
    game.value = next;
    selected.value = null;
  }

  /** Takes the run to its next state, saving it, or writing it in the journal if it has ended. */
  function advance(step: Step): void {
    if (!game.value || !table.value) return;
    const next = step(game.value, table.value);
    if (next === game.value) return;
    show(next);
    if (next.phase === 'over') recordRun(next, scoreOf(next, table.value.journey));
    saveRun(next.phase === 'over' ? null : next);
  }

  return {
    ...{ game, selected, trips, advice, trip, show },
    look: (cell: number) => (selected.value = trips.value.has(cell) ? cell : null),
    go: (cell: number) => advance((run, board) => travel(run, board, cell)),
    decide: (index: number) => advance((run, board) => decide(run, board, index)),
    spend: (index: number) => advance((run, board) => spendStop(run, board, index)),
    learn: (index: number) => advance((run, board) => learn(run, board, index)),
    leaveStop: () => advance(setOff),
  };
}

/** One player's game of The Long Way. */
export function useLongWay() {
  const { table, hasFailed, choose } = useTable();
  const run = useRun(table);
  const journeyId = ref<JourneyId>(JOURNEYS[0]!.id);
  const unfinished = shallowRef<Game | null>(null);
  const ghost = shallowRef<Ghost | null>(null);

  function pickJourney(id: JourneyId): Promise<void> {
    journeyId.value = id;
    return choose(id);
  }

  function begin(name: string, gift: GiftId, seed: number): void {
    const { names } = table.value!.journey;
    const game = newGame(table.value!, seed, tidyName(name) || names[0]!, gift);
    unfinished.value = null;
    run.show(game);
    saveRun(game);
  }

  async function resume(): Promise<void> {
    const saved = unfinished.value!;
    await pickJourney(saved.journey);
    if (!hasFailed.value) run.show(saved);
  }

  /** Reads what the browser and the link hold, and loads the journey they point to. */
  function open(linkHash: string): Promise<void> {
    loadJournal();
    ghost.value = readRace(linkHash);
    unfinished.value = savedRun();
    return pickJourney(ghost.value?.journey ?? unfinished.value?.journey ?? JOURNEYS[0]!.id);
  }

  /** Back to choosing a traveller; a run that hasn't ended can be picked up again. */
  function leave(): void {
    run.show(null);
    unfinished.value = savedRun();
  }

  return { ...run, table, hasFailed, journeyId, unfinished, ghost, open, pickJourney, begin, resume, leave };
}
