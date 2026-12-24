/** Patient Zero's state: the species, the game so far, the orders for the turn, and any rival's game. */
import { computed, ref, shallowRef } from 'vue';
import { hash } from '~/lib/long-way/random';
import { perform } from '~/lib/patient-zero/acts';
import { decide, newGame, playTurn, tableFor } from '~/lib/patient-zero/game';
import { INVADERS } from '~/lib/patient-zero/invaders';
import { readChallenge, tidyName, type Rival } from '~/lib/patient-zero/link';
import { crates, shipsInPort } from '~/lib/patient-zero/ships';
import { evolve } from '~/lib/patient-zero/traits';
import type { ActId, Game, InvaderId, Table, TraitId, World } from '~/lib/patient-zero/types';
import { loadWorld } from '~/lib/patient-zero/world';
import { loadBests, recordGame, savedGame, saveGame } from '~/stores/patient-zero';

/** Today's luck: the same for everyone who plays on the same date. */
export const todaysSeed = (now = new Date()): number =>
  hash('patient-zero', now.getFullYear(), now.getMonth() + 1, now.getDate());

/** The game on the table and the orders being given for its turn. */
function useTurn(table: () => Table | null) {
  const game = shallowRef<Game | null>(null);
  /** The game as it stood before its last turn, for showing what changed. */
  const before = shallowRef<Game | null>(null);
  const aboard = ref<string[]>([]);
  const isLow = ref(false);
  const ships = computed(() => (game.value && table() ? shipsInPort(game.value, table()!) : []));

  function show(next: Game | null, last: Game | null = null): void {
    before.value = last;
    game.value = next;
    aboard.value = [];
  }

  /** Takes a change within the turn, keeping the ships boarded. */
  function change(next: Game): void {
    game.value = next;
    saveGame(next);
  }

  /** Boards a ship or leaves it; with every crate taken, the first one boarded gives way. */
  function board(id: string): void {
    const others = aboard.value.filter((other) => other !== id);
    const isLeaving = others.length < aboard.value.length;
    aboard.value = isLeaving ? others : [...others, id].slice(-crates(game.value!));
  }

  function endTurn(): void {
    const next = playTurn(game.value!, table()!, { aboard: aboard.value, isLow: isLow.value });
    show(next, game.value);
    if (next.ending) recordGame(next);
    saveGame(next.ending ? null : next);
  }

  return {
    ...{ game, before, aboard, isLow, ships, show, board, endTurn },
    evolve: (id: TraitId) => change(evolve(game.value!, id)),
    perform: (id: ActId) => change(perform(game.value!, id)),
    choose: (index: 0 | 1) => change(decide(game.value!, table()!, index)),
  };
}

/** One player's game of Patient Zero. */
export function usePatientZero() {
  const world = shallowRef<World | null>(null);
  const hasFailed = ref(false);
  const invaderId = ref<InvaderId>(INVADERS[0]!.id);
  const table = computed(() => world.value && tableFor(world.value, invaderId.value));
  const unfinished = shallowRef<Game | null>(null);
  const rival = shallowRef<Rival | null>(null);
  const turn = useTurn(() => table.value);

  function start(port: string, name: string, seed: number): void {
    const { invader } = table.value!;
    const game = newGame(table.value!, port, seed, tidyName(name) || invader.nickname);
    unfinished.value = null;
    turn.isLow.value = false;
    turn.show(game);
    saveGame(game);
  }

  function resume(): void {
    invaderId.value = unfinished.value!.invader;
    turn.show(unfinished.value);
  }

  /** Loads the world, then whatever the browser and the link hold. */
  async function open(linkHash: string): Promise<void> {
    hasFailed.value = false;
    loadBests();
    try {
      world.value = await loadWorld();
    } catch {
      // Offline or a bad deploy: the page offers to try again.
      hasFailed.value = true;
      return;
    }
    rival.value = readChallenge(linkHash, world.value);
    unfinished.value = savedGame();
    invaderId.value = rival.value?.invader ?? unfinished.value?.invader ?? invaderId.value;
  }

  /** Back to choosing a species; a game that hasn't ended can be picked up again. */
  function leave(): void {
    turn.show(null);
    unfinished.value = savedGame();
  }

  return { ...turn, table, hasFailed, invaderId, unfinished, rival, open, start, resume, leave };
}
