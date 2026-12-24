<script setup lang="ts">
/** The water column: how far down the dive has got, from the surface to the bottom of the Challenger Deep. */
import { computed } from 'vue';
import { DEEPEST_M } from '~/lib/deep-record/depth';
import { full } from '~/lib/format';

const { depth } = defineProps<{ depth: number }>();

/** Where the midnight zone, the abyss and the trenches begin. */
const TICKS_M = [1000, 4000, 6000];

const toPercent = (metres: number) => `${(metres / DEEPEST_M) * 100}%`;
const level = computed(() => toPercent(depth));
</script>

<template>
  <!-- The page gives the same depth in words. -->
  <div class="gauge" aria-hidden="true">
    <div class="water">
      <span v-for="tick in TICKS_M" :key="tick" class="tick" :style="{ top: toPercent(tick) }">
        {{ full(tick) }} m
      </span>
      <span class="line" :style="{ height: level }"></span>
      <span class="diver" :style="{ top: level }"></span>
    </div>
  </div>
</template>

<style scoped>
.gauge {
  padding-block: 0.5rem;
}

/* The map's own ramp, light at the surface and dark at the bottom. */
.water {
  position: relative;
  height: 100%;
  min-height: 20rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: linear-gradient(var(--ramp-5), var(--ramp-3) 12%, var(--ramp-1) 45%, var(--ramp-0));
}

.tick {
  position: absolute;
  right: 0.25rem;
  padding: 0 0.25rem;
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text-muted);
  font-size: 0.6875rem;
  font-variant-numeric: tabular-nums;
  transform: translateY(-50%);
}

.line {
  position: absolute;
  top: 0;
  left: 0.875rem;
  width: 2px;
  background: var(--surface);
  transition: height var(--dive-duration) var(--ease);
}

.diver {
  position: absolute;
  left: 0.5rem;
  width: 0.875rem;
  height: 0.875rem;
  border: 2px solid var(--surface);
  border-radius: 50%;
  background: var(--accent);
  transform: translateY(-50%);
  transition: top var(--dive-duration) var(--ease);
}

.water {
  --dive-duration: calc(var(--dur-slow) * 4);
}

/* A phone has room for the column but not its figures. */
@media (max-width: 639px) {
  .tick {
    display: none;
  }
}
</style>
