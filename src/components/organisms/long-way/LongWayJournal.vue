<script setup lang="ts">
/** Everything the player's travellers of one kind have met so far, and what is still out there. */
import { computed } from 'vue';
import type { Table } from '~/lib/long-way/game';
import type { JournalPage } from '~/stores/long-way';
import LongWaySpeciesPhoto from './LongWaySpeciesPhoto.vue';

const props = defineProps<{ table: Table; page: JournalPage }>();

const met = computed(() => props.table.wildlife.species.filter((species) => props.page.met.includes(species.key)));
</script>

<template>
  <details class="rounded-lg border border-border px-3 py-2">
    <summary class="cursor-pointer text-sm">
      Field journal
      <span class="text-muted tabular-nums">{{ met.length }} of {{ table.wildlife.species.length }} met</span>
    </summary>
    <p v-if="!met.length" class="mt-2 text-sm text-muted">Blank so far. Eat something, or get chased.</p>
    <ul class="mt-2 grid grid-cols-2 gap-2">
      <li v-for="species in met" :key="species.key" class="flex items-center gap-2 text-sm">
        <LongWaySpeciesPhoto :species="species" class="size-9" />
        <a :href="`/?panel=about&taxon=${species.key}`" class="min-w-0 leading-tight hover:text-accent">
          {{ species.english }}
        </a>
      </li>
    </ul>
  </details>
</template>
