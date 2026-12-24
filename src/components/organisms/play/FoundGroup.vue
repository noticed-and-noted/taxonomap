<script setup lang="ts">
/**
 * A group with its answer showing: what its four species share, each name a link to its About, and a button that
 * lights the four up on the map.
 */
import QuietIconButton from '~/components/molecules/QuietIconButton.vue';
import { fullName, type Group } from '~/lib/play/four-of-a-kind';
import { aboutPath } from '~/lib/species/links';

defineProps<{
  group: Group;
  /** The mark that stands for the group in the result. */
  mark: string;
  /** Its species are the ones on the map. */
  isLit: boolean;
  /** The game ended before it was found. */
  isMissed?: boolean;
}>();
const emit = defineEmits<{ light: [] }>();
</script>

<template>
  <li class="found-group">
    <span class="mark" aria-hidden="true">{{ mark }}</span>
    <div class="min-w-0 flex-1">
      <h3 class="title">
        {{ group.title }}
        <span v-if="isMissed" class="missed">Missed</span>
      </h3>
      <p v-if="group.note" class="note">{{ group.note }}</p>
      <ul class="names">
        <li v-for="tile in group.tiles" :key="tile.key">
          <a :href="aboutPath(tile.key)">{{ fullName(tile) }}</a>
        </li>
      </ul>
    </div>
    <QuietIconButton
      icon="globe"
      :label="`Show on the map: ${group.title}`"
      :is-active="isLit"
      :aria-pressed="isLit"
      @click="emit('light')"
    />
  </li>
</template>

<style scoped>
.found-group {
  display: flex;
  align-items: flex-start;
  gap: 0.625rem;
  padding: 0.5rem 0.375rem 0.5rem 0.625rem;
  border-radius: var(--radius);
  background: var(--surface-2);
}

.mark {
  line-height: 1.5rem;
}

.title {
  font-size: 1rem;
  line-height: 1.5rem;
}

.missed {
  margin-left: 0.375rem;
  color: var(--text-subtle);
  font-family: var(--font-sans);
  font-size: 0.75rem;
}

.note {
  color: var(--text-subtle);
  font-size: 0.8125rem;
}

.names {
  display: flex;
  flex-wrap: wrap;
  gap: 0.125rem 0.75rem;
  color: var(--text-muted);
  font-size: 0.8125rem;
  line-height: 1.6;
}

/* The house's lifted button would vanish on this fill. */
.found-group :deep(.quiet-icon-button.is-active) {
  background: var(--accent-soft);
}
</style>
