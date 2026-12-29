<script setup lang="ts">
/**
 * Dots' title screen, over the turning globe with the controls away: what the lights are, and two ways in. The map stays
 * live under it.
 */
import { useStore } from '@nanostores/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { readLocation } from '~/lib/map/locateControl';
import { currentTheme } from '~/lib/theme';
import { $dotsState } from '~/stores/dots';
import { finishDotsIntro } from '~/stores/dots-intro';
import { $locateFailure, flyToLocation } from '~/stores/fly-to-location';

const state = useStore($dotsState);
const isLight = ref(currentTheme() === 'light');
const readTheme = () => (isLight.value = currentTheme() === 'light');
const onKey = (event: KeyboardEvent) => event.key === 'Escape' && finishDotsIntro();
onMounted(() => {
  document.addEventListener('themechange', readTheme);
  document.addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  document.removeEventListener('themechange', readTheme);
  document.removeEventListener('keydown', onKey);
});

const inWords = new Intl.NumberFormat('en-GB', {
  notation: 'compact',
  compactDisplay: 'long',
  maximumFractionDigits: 1,
});
/** Left out until the dots' own totals are in. */
const howMany = computed(() => {
  const totals = state.value.totals;
  return totals ? `${inWords.format(totals.records)} records at ${inWords.format(totals.places)} places, from` : 'From';
});

/** Puts the title away and goes to the viewer, if they allow it. */
function startNearMe() {
  finishDotsIntro();
  readLocation(flyToLocation, (failure) => $locateFailure.set(failure));
}
</script>

<template>
  <section class="dots-opening" aria-labelledby="dots-opening-title" data-testid="dots-opening">
    <div class="words">
      <h2 id="dots-opening-title" class="title font-display">
        Every {{ isLight ? 'dot' : 'light' }} is a place where someone recorded life
      </h2>
      <p class="lead">
        {{ howMany }} museum drawers to phone photos. The {{ isLight ? 'darker the dot' : 'brighter the light' }}, the
        more has been seen there.
      </p>
      <div class="actions">
        <button type="button" class="row-action row-action-primary" @click="finishDotsIntro">Look around</button>
        <button type="button" class="row-action near-me" @click="startNearMe">
          <UiIcon name="locate" />Start near me
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* Clicks and drags pass through to the globe, but for the buttons. */
.dots-opening {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  padding: 1.5rem;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--bg) 84%, transparent) 0,
    color-mix(in srgb, var(--bg) 70%, transparent) 34%,
    transparent 58%
  );
  pointer-events: none;
}
.words {
  max-width: 30rem;
  margin-left: clamp(0rem, 3vw, 2.5rem);
}
.title {
  font-size: clamp(2.125rem, 1.4rem + 2.6vw, 3.25rem);
  line-height: 1.08;
  letter-spacing: -0.015em;
}
.lead {
  margin: 1.25rem 0 1.75rem;
  font-size: 1.0625rem;
  line-height: 1.6;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  pointer-events: auto;
}
.actions button {
  min-height: 2.75rem;
  padding: 0 1.125rem;
  font-size: 0.9375rem;
}
.near-me {
  background: color-mix(in srgb, var(--surface) 80%, transparent);
}
/* Phones: the words go at the foot, under the globe. */
@media (max-width: 767.98px) and (orientation: portrait) {
  .dots-opening {
    align-items: flex-end;
    padding: 1.25rem 1.25rem calc(4rem + env(safe-area-inset-bottom));
    background: linear-gradient(
      0deg,
      color-mix(in srgb, var(--bg) 92%, transparent) 0,
      color-mix(in srgb, var(--bg) 78%, transparent) 40%,
      transparent 68%
    );
  }
}
</style>
