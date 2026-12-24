<script setup lang="ts">
/** One of a question's two choices: a photo card to press, marked right or wrong once the question is answered. */
import { computed } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import { labelOf, speciesOf, type SpeciesId } from '~/lib/closer-cousin/species';
import CousinPhoto from './CousinPhoto.vue';

const props = defineProps<{
  id: SpeciesId;
  isAnswered: boolean;
  isCloser: boolean;
  isPicked: boolean;
  shortcut: string;
}>();
const emit = defineEmits<{ pick: [] }>();

const verdict = computed(() => {
  if (!props.isAnswered) return null;
  if (props.isCloser) return 'closer';
  return props.isPicked ? 'wrong' : 'farther';
});
</script>

<template>
  <div class="cousin-choice" :class="verdict">
    <button type="button" :disabled="isAnswered" :aria-keyshortcuts="shortcut" @click="emit('pick')">
      <CousinPhoto :id="id" class="photo" />
      <span class="names">
        <span class="font-medium">{{ labelOf(id) }}</span>
        <span class="sci-name text-sm text-muted">{{ speciesOf(id).scientificName }}</span>
      </span>
    </button>
    <span v-if="verdict === 'closer'" class="verdict"><UiIcon name="check" /> Closer cousin</span>
    <span v-else-if="verdict === 'wrong'" class="verdict"><UiIcon name="close" /> Your pick</span>
  </div>
</template>

<style scoped>
.cousin-choice {
  position: relative;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  transition:
    border-color var(--dur-fast) var(--ease),
    opacity var(--dur-fast) var(--ease);
}

.cousin-choice button {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  text-align: center;
}

.photo {
  width: 100%;
  height: clamp(9rem, 26dvh, 16rem);
}

.names {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding: 0.625rem 0.5rem 0.75rem;
}

@media (hover: hover) {
  .cousin-choice:has(button:not(:disabled):hover) {
    border-color: var(--accent);
    background: var(--surface-2);
  }
}

/* The ring would be cut off by the card's own clipping. */
.cousin-choice button:focus-visible {
  outline-offset: -2px;
}

.closer {
  border-color: var(--gain);
}

.wrong {
  border-color: var(--danger);
}

.farther .photo,
.wrong .photo {
  opacity: 0.55;
}

.verdict {
  position: absolute;
  top: calc(clamp(9rem, 26dvh, 16rem) - 2rem);
  left: 50%;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.125rem 0.5rem;
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--gain);
  font-size: 0.8125rem;
  font-weight: 500;
  white-space: nowrap;
  translate: -50% 0;
}

.wrong .verdict {
  color: var(--danger);
}
</style>
