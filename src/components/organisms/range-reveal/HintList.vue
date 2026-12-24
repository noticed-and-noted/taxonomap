<script setup lang="ts">
/** The hints open so far, newest first; the last is the species' photo. */
import { computed } from 'vue';
import ListSection from '~/components/atoms/ListSection.vue';
import IconTile from '~/components/molecules/IconTile.vue';
import type { Hint } from '~/lib/range-reveal/hints';
import SpeciesPhoto from './SpeciesPhoto.vue';

const props = defineProps<{ hints: readonly Hint[]; taxonKey: number }>();
const newestFirst = computed(() => [...props.hints].reverse());
</script>

<template>
  <section aria-label="Hints">
    <ListSection class="head" title="Hints" />
    <ul class="flex flex-col gap-3">
      <li v-for="hint in newestFirst" :key="hint.id">
        <div class="flex items-center gap-3">
          <IconTile :icon="hint.icon" />
          <div class="min-w-0">
            <p class="text-xs text-subtle">{{ hint.title }}</p>
            <p class="text-sm" :class="{ letters: hint.id === 'letters' }">{{ hint.text }}</p>
          </div>
        </div>
        <SpeciesPhoto v-if="hint.id === 'photo'" class="mt-2" :taxon-key="taxonKey" alt="The species to name" />
      </li>
    </ul>
  </section>
</template>

<style scoped>
/* In line with the cards below it. */
.head {
  padding: 0 0 0.375rem;
}

.letters {
  letter-spacing: 0.12em;
  overflow-wrap: anywhere;
}
</style>
