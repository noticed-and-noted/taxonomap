<script setup lang="ts">
/** The richness prototype: estimated bird species or coverage on a map, worked out live as the filters change. */
import { computed, ref } from 'vue';
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import RichnessLegend from '~/components/organisms/richness/RichnessLegend.vue';
import RichnessMap, { type ShownHexes } from '~/components/organisms/richness/RichnessMap.vue';
import { BIRD_GROUPS, filterOf, FIRST_MONTH, LAST_MONTH, type Measure } from '~/lib/richness/view';

const MEASURES = [
  { value: 'richness', label: 'Richness' },
  { value: 'coverage', label: 'Coverage' },
] as const;

const groupId = ref(BIRD_GROUPS[0]!.id);
const fromMonth = ref(FIRST_MONTH);
const toMonth = ref(LAST_MONTH);
const measure = ref<Measure>('richness');
const shown = ref<ShownHexes>();
const status = ref('Loading bird records…');

const group = computed(() => BIRD_GROUPS.find(({ id }) => id === groupId.value) ?? BIRD_GROUPS[0]!);
const filter = computed(() => filterOf(group.value, fromMonth.value, toMonth.value));

const monthName = (month: number) => new Date(2000, month - 1).toLocaleDateString('en-GB', { month: 'long' });
</script>

<template>
  <main id="main" tabindex="-1" class="richness-page">
    <RichnessMap :filter="filter" :measure="measure" @show="shown = $event" @status="status = $event" />

    <section class="card controls" aria-label="Filters">
      <p class="text-xs text-subtle">
        <a href="/" class="underline hover:text-text">Taxonomap</a> · Experimental prototype
      </p>
      <h1 class="font-display text-xl">Bird richness</h1>
      <SegmentedControl v-model="measure" legend="Colour by" :options="MEASURES" class="mt-2 text-sm" />
      <label class="field">
        <span>Birds</span>
        <select v-model="groupId" class="picker">
          <option v-for="choice in BIRD_GROUPS" :key="choice.id" :value="choice.id">{{ choice.label }}</option>
        </select>
      </label>
      <label class="field">
        <span>From {{ monthName(fromMonth) }}</span>
        <input
          v-model.number="fromMonth"
          type="range"
          :min="FIRST_MONTH"
          :max="LAST_MONTH"
          :aria-valuetext="monthName(fromMonth)"
        />
      </label>
      <label class="field">
        <span>To {{ monthName(toMonth) }}</span>
        <input
          v-model.number="toMonth"
          type="range"
          :min="FIRST_MONTH"
          :max="LAST_MONTH"
          :aria-valuetext="monthName(toMonth)"
        />
      </label>
    </section>

    <section class="card legend" aria-label="Legend">
      <RichnessLegend v-if="shown" :measure="measure" :shown="shown" />
      <p role="status" class="text-xs text-subtle" :class="{ 'mt-2': shown && status }">{{ status }}</p>
      <p class="notes mt-2 text-xs text-subtle">
        Records since 1990 from GBIF. Estimates are experimental. Hexagons under 120 km wide cover western Europe only.
      </p>
    </section>
  </main>
</template>

<style scoped>
.richness-page {
  position: relative;
  height: 100dvh;
  overflow: clip;
}
.card {
  position: absolute;
  left: var(--edge-left);
  width: min(18rem, 100vw - var(--edge-left) - var(--edge-right));
  padding: 0.75rem 1rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.controls {
  top: var(--header-gap);
}
.legend {
  bottom: max(0.75rem, env(safe-area-inset-bottom));
}
.field {
  display: block;
  margin-top: 0.5rem;
  font-size: 0.8125rem;
  color: var(--text-muted);
}
.field input,
.picker {
  display: block;
  width: 100%;
  accent-color: var(--accent);
}
.picker {
  min-height: 2.25rem;
  margin-top: 0.25rem;
  padding: 0 0.5rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
  color: var(--text);
}
/* A phone's short map keeps to the filters and the colours, clear of the zoom buttons. */
@media (max-width: 639.98px) {
  .legend {
    width: calc(100vw - var(--edge-left) - var(--edge-right) - 3.5rem);
  }
  .field {
    display: grid;
    grid-template-columns: 7.5rem 1fr;
    align-items: center;
  }
  .picker {
    min-height: 2.75rem;
    margin-top: 0;
  }
}
</style>
