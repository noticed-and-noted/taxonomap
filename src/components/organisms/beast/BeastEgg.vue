<script setup lang="ts">
/** The egg a beast hatches from: speckled its own way for each player, rocking while it waits, cracking with each guess. */
import { computed } from 'vue';
import { hashOf } from '~/lib/beast/ranking';

const props = defineProps<{
  /** Any text; the same one always gives the same speckles. */
  seed: string;
  /** How cracked it is: 0 whole, 1 or 2. */
  cracks: number;
  isRocking: boolean;
}>();

const SPECKLE_COUNT = 26;
const WIDTH = 120;
const HEIGHT = 150;
const MIN_RADIUS = 1.5;
const RADIUS_RANGE = 5;

/** A number from 0 to `limit` that the seed settles. */
const seeded = (name: string, limit: number) => hashOf(`${props.seed}/${name}`) % limit;

const speckles = computed(() =>
  Array.from({ length: SPECKLE_COUNT }, (_unused, index) => ({
    left: seeded(`left${index}`, WIDTH),
    top: seeded(`top${index}`, HEIGHT),
    radius: MIN_RADIUS + seeded(`radius${index}`, RADIUS_RANGE),
  })),
);

const CRACKS = ['M14 72l14 9 11-13 14 15 12-14', 'M65 69l13 15 11-12 17 10M53 83l-5 15 8 8'];
</script>

<template>
  <svg
    class="egg mx-auto block h-44"
    :class="{ 'is-rocking': isRocking }"
    :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
    aria-hidden="true"
  >
    <defs>
      <clipPath id="beast-egg-shell">
        <path d="M60 4c30 0 54 48 54 86a54 54 0 0 1-108 0C6 52 30 4 60 4z" />
      </clipPath>
    </defs>
    <g clip-path="url(#beast-egg-shell)">
      <rect :width="WIDTH" :height="HEIGHT" fill="var(--ramp-6)" />
      <circle
        v-for="(speckle, index) in speckles"
        :key="index"
        :cx="speckle.left"
        :cy="speckle.top"
        :r="speckle.radius"
        fill="var(--ramp-3)"
      />
      <path
        v-for="crack in CRACKS.slice(0, cracks)"
        :key="crack"
        :d="crack"
        fill="none"
        stroke="var(--ramp-0)"
        stroke-width="2.5"
        stroke-linejoin="round"
      />
    </g>
  </svg>
</template>

<style scoped>
.egg {
  transform-origin: 50% 95%;
}
.egg.is-rocking {
  animation: rock 1.1s ease-in-out infinite;
}
@keyframes rock {
  0%,
  60%,
  100% {
    transform: rotate(0);
  }
  15%,
  45% {
    transform: rotate(-6deg);
  }
  30% {
    transform: rotate(6deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .egg.is-rocking {
    animation: none;
  }
}
:global([data-reduce-motion]) .egg.is-rocking {
  animation: none;
}
</style>
