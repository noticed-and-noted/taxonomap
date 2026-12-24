<script setup lang="ts">
/** The second half of a round: the animal is named, the player pins where it lives, and its range is given away. */
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import type { Hex, LngLat } from '~/lib/map/occGrid';
import { landingOf, loadRange } from '~/lib/noise/range';
import { distanceText } from '~/lib/noise/share';
import type { Noise } from '~/lib/noise/types';
import { aboutPath } from '~/lib/species/links';
import NoiseGlobe from './NoiseGlobe.vue';
import NoisePhoto from './NoisePhoto.vue';

const props = defineProps<{
  noise: Noise;
  isNamed: boolean;
  /** The round's points once the pin has landed; null until then. */
  points: number | null;
}>();
const emit = defineEmits<{ land: [distanceKm: number | null] }>();

const pin = shallowRef<LngLat | null>(null);
const range = shallowRef<readonly Hex[]>([]);
const nearest = shallowRef<LngLat | null>(null);
const distanceKm = ref<number | null>(null);
const isChecking = ref(false);
const hasFailed = ref(false);
const isGlobeUnsupported = ref(false);
const controller = new AbortController();

const isAnswered = computed(() => props.points !== null);
const pinVerdict = computed(() =>
  distanceKm.value === null ? 'No pin this time.' : `Your pin was ${distanceText(distanceKm.value)}.`,
);

/** Measures the pin against the animal's range, then shows the range. */
async function checkPin() {
  if (!pin.value || isChecking.value) return;
  isChecking.value = true;
  hasFailed.value = false;
  try {
    const cells = await loadRange(props.noise.taxonKey, controller.signal);
    const landing = landingOf(pin.value, cells);
    range.value = cells;
    nearest.value = landing.nearest;
    distanceKm.value = landing.distanceKm;
    emit('land', landing.distanceKm);
  } catch {
    // GBIF didn't answer: the pin stays, to be tried again.
    hasFailed.value = !controller.signal.aborted;
  } finally {
    isChecking.value = false;
  }
}

onBeforeUnmount(() => controller.abort());
</script>

<template>
  <section class="mt-8" aria-labelledby="noise-animal">
    <div class="flex items-start gap-4">
      <NoisePhoto :noise="noise" />
      <div class="min-w-0" role="status">
        <p class="text-sm text-muted">{{ isNamed ? 'Correct. That really was the' : 'Sadly not. That was the' }}</p>
        <h2 id="noise-animal" class="font-display text-2xl">{{ noise.name }}</h2>
        <p class="sci-name text-muted">{{ noise.scientificName }}</p>
      </div>
    </div>

    <p v-if="!isAnswered" class="mt-6 mb-3">Now drop a pin anywhere it lives in the wild.</p>
    <div v-else class="mt-6 mb-3" role="status">
      <p class="font-medium">
        {{ pinVerdict }} <span class="tabular-nums">{{ points }} points</span> this round.
      </p>
      <p class="mt-1 text-muted">{{ noise.fact }}</p>
    </div>

    <p v-if="isGlobeUnsupported" class="text-sm text-muted">This browser can’t draw the globe, so there’s no pin.</p>
    <NoiseGlobe
      v-else
      :pin="pin"
      :range="range"
      :nearest="nearest"
      :is-pinning="!isAnswered && !isChecking"
      @pin="pin = $event"
      @unsupported="isGlobeUnsupported = true"
    />

    <div v-if="!isAnswered" class="mt-4 flex flex-wrap items-center gap-4">
      <button type="button" class="noise-primary" :disabled="!pin || isChecking" @click="checkPin">
        {{ isChecking ? 'Checking…' : 'It lives here' }}
      </button>
      <button type="button" class="text-sm text-muted underline" @click="emit('land', null)">Skip the pin</button>
      <p v-if="hasFailed" class="text-sm text-danger" role="alert">GBIF didn’t answer. Try that again.</p>
    </div>
    <p v-else class="mt-3 text-sm text-muted">
      <template v-if="range.length">The coloured cells are where people have recorded it. </template>
      <a :href="aboutPath(noise.taxonKey)" target="_blank" class="underline">
        Explore it on the map <UiIcon name="external" size="12" class="inline" />
      </a>
    </p>
  </section>
</template>
