<script setup lang="ts">
/** The Long Way: a migration to survive, played on a globe of real records. */
import { useStore } from '@nanostores/vue';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import LongWayEnd from '~/components/organisms/long-way/LongWayEnd.vue';
import LongWayGlobe from '~/components/organisms/long-way/LongWayGlobe.vue';
import LongWayHappening from '~/components/organisms/long-way/LongWayHappening.vue';
import LongWayHud from '~/components/organisms/long-way/LongWayHud.vue';
import LongWayJournal from '~/components/organisms/long-way/LongWayJournal.vue';
import LongWayLesson from '~/components/organisms/long-way/LongWayLesson.vue';
import LongWayNotes from '~/components/organisms/long-way/LongWayNotes.vue';
import LongWayResult from '~/components/organisms/long-way/LongWayResult.vue';
import LongWayRoam from '~/components/organisms/long-way/LongWayRoam.vue';
import LongWaySetup from '~/components/organisms/long-way/LongWaySetup.vue';
import LongWayStop from '~/components/organisms/long-way/LongWayStop.vue';
import { todaysSeed, useLongWay } from '~/composables/useLongWay';
import type { GiftId } from '~/lib/long-way/types';
import { $journal, pageOf } from '~/stores/long-way';

const play = useLongWay();
const { table, hasFailed, journeyId, game, unfinished, ghost, selected, trips, advice, trip } = play;
const journal = useStore($journal);
const page = computed(() => pageOf(journal.value, journeyId.value));

const panel = ref<HTMLElement>();
const isMoving = ref(false);
const isReady = computed(() => table.value?.journey.id === journeyId.value);
const isOver = computed(() => game.value?.phase === 'over');
const ghostPath = computed(() => (ghost.value?.journey === journeyId.value ? ghost.value.path : null));

const start = (name: string, gift: GiftId) => play.begin(name, gift, ghost.value?.seed ?? todaysSeed());

function again(isSameWeather: boolean): void {
  const { name, gift, seed } = game.value!;
  play.begin(name, gift, isSameWeather ? seed : Math.floor(Math.random() * 2 ** 32));
}

onMounted(() => play.open(window.location.hash));

// Each step starts at the top of the panel, however far the last one was scrolled.
watch(
  () => [game.value?.phase, game.value?.turn],
  () => nextTick(() => panel.value?.scrollTo({ top: 0 })),
);
</script>

<template>
  <div class="long-way" :data-playing="game ? '' : undefined">
    <div class="stage">
      <LongWayGlobe
        v-if="table"
        class="size-full"
        :table="table"
        :game="game"
        :trips="isMoving ? new Map() : trips"
        :selected="selected"
        :ghost-path="ghostPath"
        @look="play.look"
        @go="play.go"
        @moving="isMoving = $event"
      />
      <LongWayHud
        v-if="game && table && !isOver"
        :game="game"
        :journey="table.journey"
        :trip="trip"
        @leave="play.leave"
      />
    </div>

    <div ref="panel" class="panel space-y-5">
      <p v-if="hasFailed" class="rounded-lg border border-border p-3">
        The world didn’t load.
        <button type="button" class="underline hover:text-accent" @click="play.pickJourney(journeyId)">
          Try again
        </button>
      </p>
      <template v-if="game && table">
        <h1 class="sr-only">The Long Way</h1>
        <LongWayEnd
          v-if="isOver && !isMoving"
          :game="game"
          :table="table"
          :ghost="ghostPath && ghost"
          :best="page.best"
          @again="again"
        />
        <p v-else-if="isMoving" class="py-6 text-center font-display text-xl text-muted">
          {{ table.journey.travelDays === 1 ? 'A day passes…' : `${table.journey.travelDays} days pass…` }}
        </p>
        <div v-else>
          <LongWayResult v-if="game.result" :result="game.result" />
          <LongWayHappening v-if="game.happening" :happening="game.happening" :table="table" @decide="play.decide" />
          <LongWayLesson v-else-if="game.phase === 'lesson'" :game="game" @learn="play.learn" />
          <LongWayStop
            v-else-if="game.phase === 'stop'"
            :game="game"
            :table="table"
            @spend="play.spend"
            @leave="play.leaveStop"
          />
          <LongWayRoam
            v-else
            :game="game"
            :table="table"
            :trip="trip"
            :advice="advice"
            :stay="trips.get(game.cell)"
            @look="play.look"
            @go="play.go"
          />
        </div>
        <button v-if="isOver" type="button" class="text-sm underline hover:text-accent" @click="play.leave">
          Choose another traveller
        </button>
      </template>
      <LongWaySetup
        v-else
        :journey-id="journeyId"
        :is-ready="isReady"
        :ghost="ghost"
        :unfinished="unfinished"
        :journal="journal"
        @pick="play.pickJourney"
        @start="start"
        @resume="play.resume"
        @forget="ghost = null"
      />
      <template v-if="table && (!game || isOver)">
        <LongWayJournal :table="table" :page="page" />
        <LongWayNotes :table="table" />
      </template>
    </div>
  </div>
</template>

<style scoped>
.long-way {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  height: 100%;
  min-height: 0;
}

.stage {
  position: relative;
  min-height: 0;
  min-width: 0;
}

/* On phones the globe keeps the top of the screen and the panel what it needs, up to a bit over half. */
.panel {
  max-height: 62dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 1rem;
  padding-bottom: max(1rem, env(safe-area-inset-bottom));
  border-top: 1px solid var(--border);
  background: var(--surface);
}

.long-way[data-playing] .panel {
  max-height: 52dvh;
}

@media (min-width: 768px) {
  .long-way {
    grid-template-rows: minmax(0, 1fr);
    grid-template-columns: minmax(0, 1fr) 25rem;
  }

  .long-way .panel,
  .long-way[data-playing] .panel {
    max-height: none;
    padding: 1.5rem;
    border-top: 0;
    border-left: 1px solid var(--border);
  }
}
</style>
