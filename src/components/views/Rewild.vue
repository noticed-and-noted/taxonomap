<script setup lang="ts">
/** Rewild: a dead valley to bring back in 50 years, and the valleys other people grew. */
import { useStore } from '@nanostores/vue';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import RewildEnd from '~/components/organisms/rewild/RewildEnd.vue';
import RewildHud from '~/components/organisms/rewild/RewildHud.vue';
import RewildNotes from '~/components/organisms/rewild/RewildNotes.vue';
import RewildRoster from '~/components/organisms/rewild/RewildRoster.vue';
import RewildScene from '~/components/organisms/rewild/RewildScene.vue';
import RewildSetup from '~/components/organisms/rewild/RewildSetup.vue';
import RewildSpecies from '~/components/organisms/rewild/RewildSpecies.vue';
import RewildTimeline from '~/components/organisms/rewild/RewildTimeline.vue';
import RewildTurn from '~/components/organisms/rewild/RewildTurn.vue';
import RewildWeb from '~/components/organisms/rewild/RewildWeb.vue';
import { todaysSeed, useRewild } from '~/composables/useRewild';
import type { ValleyId } from '~/lib/rewild/types';
import { valleyOf } from '~/lib/rewild/valleys';
import { $bestScores } from '~/stores/rewild';

const rewild = useRewild();
const { valleyId, wildlife, table, hasFailed, game, unfinished, isVisit, isLinkBroken, selected, legacy } = rewild;
const bestScores = useStore($bestScores);

const view = ref<'valley' | 'web'>('valley');
/** The seed of a visited valley, for taking it on with the same weather and events. */
const luck = ref<number | null>(null);
const panel = useTemplateRef<HTMLElement>('panel');

/** Every year there is to show: the run so far, then the years alone once it is over. */
const years = computed(() => [...(game.value?.history ?? []), ...(legacy.value?.alone ?? [])]);
const shownYear = ref(0);
const year = computed(
  () =>
    years.value[shownYear.value] ?? { numbers: table.value!.cast.map(() => 0), land: valleyOf(valleyId.value).land },
);

// A run follows its own latest year; a finished one opens as its keeper left it, for the timeline to move from there.
watch(
  () => game.value?.year,
  (now) => (shownYear.value = now ?? 0),
);

const picked = computed({
  get: () => selected.value,
  set: (place: number | null) => {
    selected.value = place;
    void nextTick(() => panel.value?.scrollTo({ top: 0 }));
  },
});
watch(legacy, () => nextTick(() => panel.value?.scrollTo({ top: 0 })));

/** What the keeper can do about a species while the run lasts. */
function handOn(place: number) {
  if (!game.value || legacy.value) return undefined;
  const { money, standing, choice } = game.value;
  return { money, standing: standing[place]!, isChoosing: choice !== null };
}

function again(isSameLuck: boolean): void {
  const { seed, name } = game.value!;
  luck.value = isSameLuck ? seed : Math.floor(Math.random() * 2 ** 32);
  // A visitor starts from the first page, to put their own name to it.
  if (isVisit.value) leave();
  else rewild.start(name, luck.value);
}

/** Back to the first page. A visited valley leaves the address too, so a reload doesn't go back to it. */
function leave(): void {
  history.replaceState(history.state, '', window.location.pathname);
  rewild.leave();
}

const openLink = () => rewild.open(window.location.hash);
/** A visit that failed starts over from its link; otherwise only the picked valley is loaded again. */
const retry = () => (window.location.hash ? openLink() : rewild.pickValley(valleyId.value));
onMounted(() => {
  void openLink();
  window.addEventListener('hashchange', openLink);
});
onBeforeUnmount(() => window.removeEventListener('hashchange', openLink));
</script>

<template>
  <div class="rewild" :data-playing="game ? '' : undefined">
    <div class="stage">
      <template v-if="table && wildlife">
        <RewildScene
          v-show="view === 'valley' || !game"
          :valley="table.valley"
          :wildlife="wildlife"
          :year="year"
          :picked="picked"
          @pick="game && (picked = $event)"
        />
        <template v-if="game">
          <RewildWeb
            v-if="view === 'web'"
            :class="{ 'above-timeline': legacy }"
            :cast="table.cast"
            :year="year"
            :picked="picked"
            @pick="picked = $event"
          />
          <RewildHud v-model:view="view" :year="shownYear" :land="year.land" :is-over="!!legacy" @leave="leave" />
          <RewildTimeline v-if="legacy" v-model="shownYear" :last="years.length - 1" />
        </template>
      </template>
    </div>

    <div class="side">
      <div ref="panel" class="panel">
        <p v-if="hasFailed" class="m-4 rounded-lg border border-border p-3" role="alert">
          The valley didn’t load.
          <button type="button" class="underline hover:text-accent" @click="retry">Try again</button>
        </p>
        <template v-if="game && table && wildlife">
          <h1 v-if="!legacy" class="sr-only">Rewild: {{ table.valley.name }}</h1>
          <RewildSpecies
            v-if="picked !== null"
            :place="picked"
            :table="table"
            :year="year"
            :history="years"
            :hand="handOn(picked)"
            @close="picked = null"
            @pick="picked = $event"
            @move="rewild.make"
          />
          <template v-else-if="legacy">
            <RewildEnd
              :key="game.moves"
              :game="game"
              :table="table"
              :wildlife="wildlife"
              :legacy="legacy"
              :run="rewild.runOf(game)"
              :best="bestScores[valleyId] ?? 0"
              :is-visit="isVisit"
              @again="again"
            />
            <RewildNotes :valley="table.valley" :wildlife="wildlife" />
          </template>
          <RewildRoster v-else :game="game" :table="table" @pick="picked = $event" />
        </template>
        <template v-else>
          <RewildSetup
            :model-value="valleyId"
            :is-ready="!!table"
            :unfinished="unfinished"
            :is-link-broken="isLinkBroken"
            :best-scores="bestScores"
            @update:model-value="(id: ValleyId) => rewild.pickValley(id)"
            @start="(name: string) => rewild.start(name, luck ?? todaysSeed())"
            @resume="rewild.resume"
          />
          <RewildNotes v-if="table && wildlife" :valley="table.valley" :wildlife="wildlife" />
        </template>
      </div>
      <RewildTurn v-if="game && !legacy" :game="game" @move="rewild.make" @run="rewild.letRun" />
    </div>
  </div>
</template>

<style scoped>
.rewild {
  display: grid;
  grid-template-rows: minmax(0, 1fr) minmax(0, 1.5fr);
  height: 100%;
  min-height: 0;
}

.stage {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: clip;
}

.stage .above-timeline {
  bottom: 4.5rem;
}

.side {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-top: 1px solid var(--border);
  background: var(--surface);
}

.panel {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

@media (min-width: 768px) {
  .rewild {
    grid-template-rows: minmax(0, 1fr);
    grid-template-columns: minmax(0, 1fr) 25rem;
  }

  .side {
    border-top: 0;
    border-left: 1px solid var(--border);
  }
}
</style>
