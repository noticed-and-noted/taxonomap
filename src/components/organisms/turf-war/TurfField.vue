<script setup lang="ts">
/** The turf being fought over: a hexagon per round, taken by whoever wins it, marked with their town's initial. */
import type { Round, Winner } from '~/lib/turf-war/battle';
import { CONTESTS, type ContestId } from '~/lib/turf-war/cards';

const props = defineProps<{
  contests: readonly ContestId[];
  rounds: readonly Round[];
  homeTown: string;
  awayTown: string;
  /** The round being played, outlined; none once it's over. */
  activeIndex?: number | undefined;
}>();

/** The mark in a hexagon: the winner's initial, a dash for a draw, or nothing yet. */
function markOf(winner: Winner | undefined): string {
  if (!winner) return '';
  if (winner === 'draw') return '–';
  return (winner === 'home' ? props.homeTown : props.awayTown).charAt(0).toUpperCase();
}

/** A round's result in words, for screen readers. */
function resultOf(winner: Winner | undefined): string {
  if (!winner) return 'not played yet';
  if (winner === 'draw') return 'drawn';
  return `won by ${winner === 'home' ? props.homeTown : props.awayTown}`;
}
</script>

<template>
  <ol class="field" aria-label="Rounds">
    <li v-for="(contest, index) in contests" :key="contest" :class="{ active: index === activeIndex }">
      <svg viewBox="0 0 44 50" class="hex" :class="rounds[index]?.winner" aria-hidden="true">
        <path d="M22 2 42 13.5v23L22 48 2 36.5v-23z" />
        <text x="22" y="31" text-anchor="middle">{{ markOf(rounds[index]?.winner) }}</text>
      </svg>
      <span class="label">{{ CONTESTS[contest].label }}</span>
      <span class="sr-only">, {{ resultOf(rounds[index]?.winner) }}</span>
    </li>
  </ol>
</template>

<style scoped>
.field {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.25rem;
  max-width: 34rem;
  margin: 0 auto;
}

.field > li {
  display: grid;
  justify-items: center;
  align-content: start;
  gap: 0.25rem;
  color: var(--text-muted);
  font-size: 0.75rem;
  line-height: 1.2;
  text-align: center;
}

.field > li.active {
  color: var(--text);
  font-weight: 600;
}

.hex {
  width: 2.75rem;
  fill: var(--surface);
  stroke: var(--border-strong);
  stroke-width: 1.5;
  transition: fill var(--dur-slow) var(--ease);
}

.active .hex {
  stroke: var(--accent);
  stroke-width: 3;
}

/* The two sides sit at the ramp's dark and light ends, so they differ in lightness as well as hue. */
.hex.home {
  fill: var(--ramp-2);
}

.hex.away {
  fill: var(--ramp-6);
}

.hex.draw {
  fill: var(--surface-3);
}

.hex text {
  fill: var(--text);
  stroke: none;
  font-size: 1.25rem;
  font-weight: 600;
}

.hex.home text {
  fill: white;
}

.hex.away text {
  fill: black;
}
</style>
