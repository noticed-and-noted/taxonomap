<script setup lang="ts">
/** Dots' only filter: every record's dots, or those of one group of life, each in its own colour. */
import { useStore } from '@nanostores/vue';
import { $dotGroup } from '~/stores/dots';
import { clearHexSelection, $taxonKeys } from '~/stores/explorer';
import { setMapMode } from '~/stores/mode';
import { TAXON_GROUPS, type TaxonGroup } from '~/stores/taxon';

const picked = useStore($dotGroup);

/** Shows a group's dots, or every one; the dot picked may not be among them. */
function pick(group?: TaxonGroup) {
  clearHexSelection();
  $taxonKeys.set(group ? group.taxa.map(({ key }) => key) : []);
}
</script>

<template>
  <div class="space-y-3 pt-3.5 text-sm">
    <p class="text-muted">Choose one. Each has its own colour.</p>
    <div class="grid grid-cols-3 gap-1" role="group" aria-label="Group">
      <button type="button" class="filter-key col-span-3" :aria-pressed="!picked" @click="pick()">All life</button>
      <button
        v-for="group in TAXON_GROUPS"
        :key="group.label"
        type="button"
        class="filter-key truncate px-1.5"
        :aria-pressed="picked?.label === group.label"
        @click="pick(group)"
      >
        {{ group.label }}
      </button>
    </div>
    <p class="text-xs text-subtle">
      Looking for one species, or one year?
      <button type="button" class="text-text underline underline-offset-2" @click="setMapMode('explore')">
        Open Explore
      </button>
    </p>
  </div>
</template>
