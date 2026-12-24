<script setup lang="ts">
/** Patient Zero: one stowaway against the world, played on a globe of real ports, climates and records. */
import { useStore } from '@nanostores/vue';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import PanelTabs from '~/components/atoms/PanelTabs.vue';
import ToggleSwitch from '~/components/atoms/ToggleSwitch.vue';
import OutbreakEnd from '~/components/organisms/patient-zero/OutbreakEnd.vue';
import OutbreakEvent from '~/components/organisms/patient-zero/OutbreakEvent.vue';
import OutbreakGlobe from '~/components/organisms/patient-zero/OutbreakGlobe.vue';
import OutbreakHud from '~/components/organisms/patient-zero/OutbreakHud.vue';
import OutbreakNews from '~/components/organisms/patient-zero/OutbreakNews.vue';
import OutbreakNotes from '~/components/organisms/patient-zero/OutbreakNotes.vue';
import OutbreakPlace from '~/components/organisms/patient-zero/OutbreakPlace.vue';
import OutbreakSetup from '~/components/organisms/patient-zero/OutbreakSetup.vue';
import OutbreakShips from '~/components/organisms/patient-zero/OutbreakShips.vue';
import OutbreakTraits from '~/components/organisms/patient-zero/OutbreakTraits.vue';
import OutbreakWorld from '~/components/organisms/patient-zero/OutbreakWorld.vue';
import { todaysSeed, usePatientZero } from '~/composables/usePatientZero';
import { yearOf } from '~/lib/patient-zero/calendar';
import { INVADERS, invaderOf } from '~/lib/patient-zero/invaders';
import type { OutbreakLayer } from '~/lib/patient-zero/types';
import { prefersReducedMotion } from '~/stores/reading';
import { $bests } from '~/stores/patient-zero';

type Tab = 'ships' | 'evolve' | 'world';

const REPLAY_MS = 140;

const play = usePatientZero();
const { table, hasFailed, invaderId, game, before, ships, aboard, isLow, unfinished, rival } = play;
const bests = useStore($bests);

const panel = ref<HTMLElement>();
const tab = ref<Tab>('ships');
const startPort = ref(INVADERS[0]!.starts[0]!);
const looked = ref<number | null>(null);
const layer = ref<OutbreakLayer>('yours');
const replayTurn = ref<number | null>(null);
const isOver = computed(() => Boolean(game.value?.ending));
const rivalHere = computed(() => (rival.value?.invader === invaderId.value ? rival.value : null));
const tabs = computed(() => [
  { value: 'ships' as const, label: 'Ships' },
  { value: 'evolve' as const, label: 'Evolve', count: game.value?.points ?? 0 },
  { value: 'world' as const, label: 'World' },
]);

let replayTimer: ReturnType<typeof setInterval> | undefined;

function stopReplay(): void {
  clearInterval(replayTimer);
  replayTurn.value = null;
}

/** Plays the years again on the globe, for whichever invasion it shows. */
function toggleReplay(): void {
  if (replayTurn.value !== null) return stopReplay();
  replayTurn.value = 0;
  // Its frames are discrete steps, not motion, so it only slows down for viewers who prefer less of it.
  replayTimer = setInterval(
    () => {
      if (replayTurn.value === null || replayTurn.value >= game.value!.turn) stopReplay();
      else replayTurn.value += 1;
    },
    prefersReducedMotion() ? REPLAY_MS * 3 : REPLAY_MS,
  );
}

function begin(port: string, name: string, seed: number): void {
  stopReplay();
  looked.value = null;
  layer.value = 'yours';
  tab.value = 'ships';
  play.start(port, name, seed);
}

function again(isSameLuck: boolean): void {
  const { start, name, seed } = game.value!;
  begin(start, name, isSameLuck ? seed : Math.floor(Math.random() * 2 ** 32));
}

function leave(): void {
  stopReplay();
  looked.value = null;
  play.leave();
}

watch([invaderId, rival], () => (startPort.value = rivalHere.value?.start ?? invaderOf(invaderId.value).starts[0]!));
// A new game, an event and the end each start at the top of the panel, however far it was scrolled.
watch([() => game.value === null, () => game.value?.turn, isOver], () =>
  nextTick(() => panel.value?.scrollTo({ top: 0 })),
);

onMounted(() => play.open(window.location.hash));
onBeforeUnmount(stopReplay);
</script>

<template>
  <div class="patient-zero" :data-playing="game ? '' : undefined">
    <div class="stage">
      <OutbreakGlobe
        v-if="table"
        class="size-full"
        :table="table"
        :game="game"
        :before="before"
        :start-port="startPort"
        :ships="game?.event ? [] : ships"
        :aboard="aboard"
        :layer="layer"
        :replay-turn="replayTurn"
        :rival-reached="rivalHere?.reached ?? null"
        :looked="looked"
        @board="play.board"
        @look="looked = $event"
      />
      <OutbreakHud v-if="game && !isOver" :game="game" @leave="leave" />
      <p v-if="replayTurn !== null" class="replay font-display text-4xl tabular-nums">{{ yearOf(replayTurn) }}</p>
      <OutbreakPlace v-if="table && looked !== null" :table="table" :game="game" :place="looked" />
    </div>

    <div class="side">
      <div ref="panel" class="panel space-y-5">
        <p v-if="hasFailed" class="rounded-lg border border-border p-3">
          The world didn’t load.
          <button type="button" class="underline hover:text-accent" @click="play.open('')">Try again</button>
        </p>
        <template v-if="game && table">
          <h1 class="sr-only">Patient Zero</h1>
          <template v-if="isOver">
            <OutbreakEnd
              v-model:layer="layer"
              :game="game"
              :table="table"
              :rival="rivalHere"
              :best="bests[invaderId] ?? 0"
              :is-replaying="replayTurn !== null"
              @again="again"
              @replay="toggleReplay"
            />
            <button type="button" class="text-sm underline hover:text-accent" @click="leave">Be something else</button>
          </template>
          <template v-else>
            <OutbreakNews :news="game.news" :year="yearOf(game.turn)" />
            <OutbreakEvent v-if="game.event" :id="game.event" @choose="play.choose" />
            <div v-else>
              <PanelTabs v-model="tab" class="tabs" :tabs="tabs" label="What to do" id-prefix="outbreak" />
              <div
                :id="`outbreak-panel-${tab}`"
                class="pt-4"
                role="tabpanel"
                tabindex="0"
                :aria-labelledby="`outbreak-tab-${tab}`"
              >
                <OutbreakShips
                  v-if="tab === 'ships'"
                  :game="game"
                  :ships="ships"
                  :aboard="aboard"
                  @board="play.board"
                />
                <OutbreakTraits
                  v-else-if="tab === 'evolve'"
                  :game="game"
                  @evolve="play.evolve"
                  @perform="play.perform"
                />
                <OutbreakWorld v-else :game="game" :table="table" />
              </div>
            </div>
          </template>
        </template>
        <OutbreakSetup
          v-else-if="table"
          v-model:invader-id="invaderId"
          v-model:start-port="startPort"
          :table="table"
          :rival="rival"
          :unfinished="unfinished"
          :bests="bests"
          @start="(port, name) => begin(port, name, rival?.seed ?? todaysSeed())"
          @resume="play.resume"
          @forget="rival = null"
        />
        <OutbreakNotes v-if="table && (!game || isOver)" />
      </div>

      <div v-if="game && !isOver && !game.event" class="orders">
        <ToggleSwitch v-model="isLow" label="Lie low" class="low" />
        <button
          type="button"
          class="flex-1 rounded-md bg-accent px-4 py-3 font-medium text-accent-contrast"
          @click="play.endTurn"
        >
          {{ aboard.length ? 'Set sail' : 'Stay ashore' }}, on to {{ yearOf(game.turn + 1) }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.patient-zero {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  height: 100%;
  min-height: 0;
}

.stage {
  position: relative;
  min-width: 0;
  min-height: 0;
}

.replay {
  position: absolute;
  inset: 1rem auto auto 1rem;
  pointer-events: none;
}

/* On phones the globe keeps the top of the screen and the panel what it needs, up to a bit over half. */
.side {
  display: flex;
  flex-direction: column;
  max-height: 60dvh;
  min-height: 0;
  border-top: 1px solid var(--border);
  background: var(--surface);
}

.patient-zero[data-playing] .side {
  max-height: 56dvh;
}

.panel {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 1rem;
}

.tabs {
  margin-inline: -1rem;
  border-top: 1px solid var(--border);
}

.orders {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.5rem 1rem;
  padding-bottom: max(0.5rem, env(safe-area-inset-bottom));
  border-top: 1px solid var(--border);
}

.orders .low {
  width: auto;
}

@media (min-width: 768px) {
  .patient-zero {
    grid-template-rows: minmax(0, 1fr);
    grid-template-columns: minmax(0, 1fr) 25rem;
  }

  .patient-zero .side,
  .patient-zero[data-playing] .side {
    max-height: none;
    border-top: 0;
    border-left: 1px solid var(--border);
  }

  .panel {
    flex: 1;
    padding: 1.5rem;
  }

  .tabs {
    margin-inline: -1.5rem;
    padding-inline: 1rem;
  }

  .orders {
    padding: 0.75rem 1.5rem;
  }
}
</style>
