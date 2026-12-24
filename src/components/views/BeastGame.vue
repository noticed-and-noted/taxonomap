<script setup lang="ts">
/**
 * Birthday Beast: pick a day of the year and a place, guess which of three animals recorded there on that day is
 * yours, then hatch it as a card to share. The birthday and place live only in this component: not in the URL, nor in
 * storage.
 */
import { computed, nextTick, ref, shallowRef } from 'vue';
import BeastEgg from '~/components/organisms/beast/BeastEgg.vue';
import BeastForm from '~/components/organisms/beast/BeastForm.vue';
import BeastGuess from '~/components/organisms/beast/BeastGuess.vue';
import BeastResult from '~/components/organisms/beast/BeastResult.vue';
import BeastShared from '~/components/organisms/beast/BeastShared.vue';
import { useLatestLoad } from '~/composables/useLatestLoad';
import { drawBeast, type Draw } from '~/lib/beast/draw';
import { seedOf } from '~/lib/beast/ranking';
import { sharedSpeciesKey, withArticle, type CardDetails } from '~/lib/beast/words';

type Stage = 'form' | 'searching' | 'guessing' | 'hatched';

const stage = ref<Stage>('form');
const details = shallowRef<CardDetails | null>(null);
const draw = shallowRef<Draw | null>(null);
/** How many wrong guesses have cracked the egg. */
const cracks = ref(0);
/** How many guesses it took; null when the player asked to be shown. */
const guesses = ref<number | null>(null);
const hasFoundNothing = ref(false);
const heading = ref<HTMLElement>();
const { error, run } = useLatestLoad();

const sharedKey = sharedSpeciesKey(window.location.search);
const hasPlayed = ref(false);

const FIRST_TRY = 1;
const title = computed(() => {
  if (stage.value === 'searching') return 'Searching the field notes…';
  if (stage.value === 'guessing') return 'Which one is yours?';
  if (stage.value === 'form' || !draw.value) return 'Birthday Beast';
  if (guesses.value === FIRST_TRY) return `First guess! You’re ${withArticle(draw.value.beast)}`;
  return `You’re ${withArticle(draw.value.beast)}`;
});

/** Moves on, taking keyboard and screen reader users to the new stage's heading. */
async function goTo(next: Stage) {
  stage.value = next;
  await nextTick();
  heading.value?.focus();
}

async function search(chosen: CardDetails) {
  details.value = chosen;
  cracks.value = 0;
  guesses.value = null;
  hasFoundNothing.value = false;
  hasPlayed.value = true;
  void goTo('searching');
  await run(async (signal) => {
    const drawn = await drawBeast(chosen.birthday, chosen.place, signal);
    if (signal.aborted) return;
    draw.value = drawn;
    hasFoundNothing.value = drawn === null;
  });
  if (error.value || !draw.value || hasFoundNothing.value) return goTo('form');
  // With nothing to guess between, the egg hatches by itself.
  return goTo(draw.value.options.length > 1 ? 'guessing' : 'hatched');
}

function reveal(count: number | null) {
  guesses.value = count;
  void goTo('hatched');
}
</script>

<template>
  <div>
    <h1 ref="heading" tabindex="-1" class="text-center font-display text-3xl outline-none sm:text-4xl">{{ title }}</h1>

    <template v-if="stage === 'form'">
      <p class="mt-3 mb-6 text-center text-muted">
        Every day of the year, somebody photographs a wild animal. Find the one from your birthday, near you.
      </p>
      <BeastShared v-if="sharedKey && !hasPlayed" :species-key="sharedKey" />
      <p v-if="error" class="mb-4 text-center text-sm text-danger" role="alert">
        GBIF didn’t answer. Give it a moment and try again.
      </p>
      <p v-else-if="hasFoundNothing" class="mb-4 text-center text-sm text-muted" role="alert">
        No animal turned up for that day. Try another place.
      </p>
      <BeastForm @start="search" />
    </template>

    <div v-else-if="stage !== 'hatched' && details" class="mt-6">
      <BeastEgg
        :seed="seedOf(details.birthday, details.place)"
        :cracks="cracks"
        :is-rocking="stage === 'searching' || cracks > 0"
      />
      <BeastGuess v-if="stage === 'guessing' && draw" class="mt-6" :draw="draw" @miss="cracks++" @reveal="reveal" />
    </div>

    <template v-else-if="draw && details">
      <BeastResult class="mt-6" :beast="draw.beast" :details="details" />
      <button type="button" class="tour-btn mx-auto mt-6 flex" @click="goTo('form')">Find someone else’s beast</button>
    </template>
  </div>
</template>
