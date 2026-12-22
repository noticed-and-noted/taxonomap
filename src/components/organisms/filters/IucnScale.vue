<script setup lang="ts">
/** The IUCN Red List filter as one scale of coloured codes, from extinct to data deficient. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import { IUCN_LABELS } from '~/lib/format';
import { $iucn, IUCN_CATEGORIES } from '~/stores/explorer';

type Category = (typeof IUCN_CATEGORIES)[number];

const picked = useStore($iucn);
/** The head names one picked category ("Endangered"), or counts several. */
const pickedSummary = computed(() => {
  if (picked.value.length > 1) return `${picked.value.length} set`;
  return picked.value[0] ? IUCN_LABELS[picked.value[0]] : undefined;
});

/** Each category's fill, on its bar and on the whole cell once picked, with the text colour over it. */
const TONES: Record<Category, readonly [string, string]> = {
  EX: ['--iucn-ex', '--iucn-ex-text'],
  EW: ['--iucn-ew', '--iucn-ew-text'],
  CR: ['--iucn-cr', '--iucn-cr-text'],
  EN: ['--iucn-en', '--iucn-en-text'],
  VU: ['--iucn-vu', '--iucn-vu-text'],
  NT: ['--iucn-nt', '--iucn-nt-text'],
  LC: ['--iucn-scale-lc', '--iucn-nt-text'],
  DD: ['--text-muted', '--bg'],
};

function toneStyle(category: Category) {
  const [fill, text] = TONES[category];
  return { '--tone': `var(${fill})`, '--on-tone': `var(${text})` };
}

/** Adds the category to the filter, or takes it out. */
function toggle(category: Category) {
  const current = $iucn.get();
  $iucn.set(current.includes(category) ? current.filter((code) => code !== category) : [...current, category]);
}
</script>

<template>
  <fieldset class="min-w-0">
    <legend class="w-full"><ListSection title="Red List" heading-tag="span" :detail="pickedSummary" /></legend>
    <div class="grid grid-cols-8 gap-0.5">
      <button
        v-for="category in IUCN_CATEGORIES"
        :key="category"
        type="button"
        class="cell"
        :style="toneStyle(category)"
        :aria-pressed="picked.includes(category)"
        :aria-label="`${category}, ${IUCN_LABELS[category]}`"
        :data-tip="IUCN_LABELS[category]"
        @click="toggle(category)"
      >
        {{ category }}
      </button>
    </div>
  </fieldset>
</template>

<style scoped>
.cell {
  position: relative;
  min-height: 2rem;
  background: var(--surface-2);
  box-shadow: inset 0 -4px 0 var(--tone);
  color: var(--text-muted);
  font-size: 0.71875rem;
  font-weight: 500;
  cursor: pointer;
}
.cell:hover {
  color: var(--text);
  background: var(--surface-3);
}
.cell[aria-pressed='true'] {
  background: var(--tone);
  box-shadow: none;
  color: var(--on-tone);
}
.cell::after {
  content: attr(data-tip);
  position: absolute;
  bottom: calc(100% + 0.375rem);
  left: 50%;
  z-index: 2;
  display: none;
  translate: -50% 0;
  padding: 0.25rem 0.5rem;
  border-radius: var(--radius-sm);
  background: var(--text);
  color: var(--bg);
  font-size: 0.71875rem;
  font-weight: 400;
  white-space: nowrap;
  pointer-events: none;
}
.cell:focus-visible::after {
  display: block;
}
@media (hover: hover) {
  .cell:hover::after {
    display: block;
  }
}
/* The end cells' tips stay inside the panel. */
.cell:first-child::after {
  left: 0;
  translate: none;
}
.cell:last-child::after {
  right: 0;
  left: auto;
  translate: none;
}
@media (pointer: coarse) {
  .cell {
    min-height: 2.75rem;
  }
}
</style>
