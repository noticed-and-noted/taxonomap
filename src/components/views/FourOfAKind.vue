<script setup lang="ts">
/**
 * Four of a Kind (client:only): a daily board of 16 species to sort into four hidden groups, in a panel beside the map
 * (a sheet over it on phones). Each group found lights up on the map, whose filters and view the viewer gets back on
 * leaving. `?board=` opens any board by its number, to try.
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import ResponsivePanel from '~/components/molecules/ResponsivePanel.vue';
import MapProgress from '~/components/organisms/map/MapProgress.vue';
import FoundGroup from '~/components/organisms/play/FoundGroup.vue';
import GameResult from '~/components/organisms/play/GameResult.vue';
import TileGrid from '~/components/organisms/play/TileGrid.vue';
import { useFourOfAKind } from '~/composables/useFourOfAKind';
import { pluralise } from '~/lib/format';
import { boardNumberOn, GROUP_MARKS, GROUP_SIZE, MAX_MISTAKES, type Group } from '~/lib/play/four-of-a-kind';
import { borrowMap, lightUp } from '~/stores/borrowed-map';
import { $trialBoard } from '~/stores/four-of-a-kind';
import { $mapUnsupported } from '~/stores/map-messages';

const trialNumber = $trialBoard.get();
const isTrial = trialNumber !== null;
const boardNumber = trialNumber ?? boardNumberOn(new Date());

const game = useFourOfAKind(boardNumber, isTrial);
const { picked, message, standing, foundGroups, missedGroups, openLabels, mistakesLeft, result } = game;

const isPanelOpen = ref(true);
const litTitle = ref<string | null>(null);
/** Each group lit drops a phone's tall sheet to half height, to show the map. */
const glances = ref(0);
const mapUnsupported = useStore($mapUnsupported);

const isPlaying = computed(() => standing.value.status === 'playing');
const canSubmit = computed(() => picked.value.length === GROUP_SIZE);
const markOf = (group: Group) => GROUP_MARKS[game.board.indexOf(group)]!;

/** Shows a group's four species on the map. */
function light(group: Group) {
  litTitle.value = group.title;
  glances.value++;
  lightUp(group.tiles.map((tile) => tile.key));
}

function submit() {
  if (game.submit()) light(foundGroups.value.at(-1)!);
}

let giveMapBack = () => {};
onMounted(() => {
  giveMapBack = borrowMap();
  const lastFound = foundGroups.value.at(-1);
  if (lastFound) light(lastFound);
});
onBeforeUnmount(() => giveMapBack());
</script>

<template>
  <div class="pointer-events-none absolute inset-0 z-10">
    <MapProgress class="absolute left-1/2 top-3 -translate-x-1/2" />
    <ResponsivePanel
      class="pointer-events-auto"
      title="Four of a Kind"
      tab-label="Game"
      :subtitle="[`Board ${boardNumber}`]"
      :open="isPanelOpen"
      :map-glance="glances"
      collapsible
      @close="isPanelOpen = false"
      @collapse="isPanelOpen = false"
      @open="isPanelOpen = true"
    >
      <div class="flex flex-col gap-3">
        <GameResult
          v-if="!isPlaying"
          :is-won="standing.status === 'won'"
          :mistakes="standing.mistakes"
          :result="result"
          :is-trial="isTrial"
        />
        <p v-else-if="foundGroups.length === 0" class="text-sm text-muted">
          Find four groups of four. A group can share a family, a word in its names or a place on the map.
        </p>

        <ul v-if="foundGroups.length || !isPlaying" class="flex flex-col gap-1.5">
          <FoundGroup
            v-for="group in foundGroups"
            :key="group.title"
            :group="group"
            :mark="markOf(group)"
            :is-lit="litTitle === group.title"
            @light="light(group)"
          />
          <template v-if="!isPlaying">
            <FoundGroup
              v-for="group in missedGroups"
              :key="group.title"
              :group="group"
              :mark="markOf(group)"
              :is-lit="litTitle === group.title"
              is-missed
              @light="light(group)"
            />
          </template>
        </ul>

        <template v-if="isPlaying">
          <TileGrid :labels="openLabels" :picked="picked" @toggle="game.toggle" />

          <div class="flex min-h-5 items-center justify-between gap-3 text-[0.8125rem]">
            <p role="status">{{ message }}</p>
            <p class="flex shrink-0 items-center gap-1.5 text-subtle">
              <span class="sr-only">{{ mistakesLeft }} {{ pluralise(mistakesLeft, 'mistake') }} left</span>
              <span aria-hidden="true">Mistakes left</span>
              <span
                v-for="position in MAX_MISTAKES"
                :key="position"
                class="life"
                :class="{ spent: position > mistakesLeft }"
                aria-hidden="true"
              ></span>
            </p>
          </div>

          <div class="controls">
            <button type="button" class="tour-btn" @click="game.shuffle">Shuffle</button>
            <button type="button" class="tour-btn" :aria-disabled="!picked.length" @click="game.clear">Clear</button>
            <button type="button" class="tour-btn primary ml-auto" :aria-disabled="!canSubmit" @click="submit">
              Submit
            </button>
          </div>
        </template>

        <p v-if="mapUnsupported" class="text-[0.8125rem] text-subtle">
          The map can’t draw in this browser, but the game works without it.
        </p>
      </div>
    </ResponsivePanel>

    <!-- Phones: the sheet slides right away, so this brings it back. Desktop's panel has its own tab. -->
    <button
      v-if="!isPanelOpen"
      type="button"
      class="show-game tour-btn primary pointer-events-auto absolute left-1/2 -translate-x-1/2 md:hidden"
      @click="isPanelOpen = true"
    >
      Back to the game
    </button>
  </div>
</template>

<style scoped>
/* Kept in reach at the panel's foot (over its 0.75rem padding) where the board is taller than the panel. */
.controls {
  position: sticky;
  bottom: -0.75rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: -0.75rem;
  padding-block: 0.375rem 0.75rem;
  background: var(--surface);
}

.life {
  width: 0.5rem;
  height: 0.5rem;
  border: 1px solid var(--text-subtle);
  border-radius: 50%;
  background: var(--text-subtle);
}

.life.spent {
  background: transparent;
}

.tour-btn[aria-disabled='true'] {
  opacity: 0.55;
  cursor: default;
}

.show-game {
  bottom: var(--phone-bar-lift);
}
</style>
