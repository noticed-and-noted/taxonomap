<script setup lang="ts">
/**
 * The preview's "Open in" choices, the main one (what Enter does) first. Phones: icon tiles over captions,
 * as the filter rail. From 640 px: a list of rows, each with its shortcut (Option or Alt and its place in the list).
 */
import KeyHint from '~/components/atoms/KeyHint.vue';
import PathIcon from '~/components/atoms/PathIcon.vue';
import type { Opening, OpeningId } from '~/lib/openings';
import { choiceModifierKey } from '~/lib/shortcut-keys';

const { openings, aboutHref, hasNoRichness } = defineProps<{
  openings: Opening[];
  /** About is a link, so it can open in a new tab. */
  aboutHref: string;
  /** Richness has no map of this group. */
  hasNoRichness: boolean;
}>();
const emit = defineEmits<{ pick: [id: OpeningId] }>();

const modifier = choiceModifierKey();

const isUnavailable = (id: OpeningId) => id === 'richness' && hasNoRichness;

function pick(id: OpeningId) {
  if (!isUnavailable(id)) emit('pick', id);
}
</script>

<template>
  <div class="openings" role="group" aria-labelledby="taxon-openings-label">
    <p id="taxon-openings-label" class="label">Open in</p>
    <component
      :is="opening.id === 'about' ? 'a' : 'button'"
      v-for="(opening, index) in openings"
      :key="opening.id"
      :type="opening.id === 'about' ? undefined : 'button'"
      :href="opening.id === 'about' ? aboutHref : undefined"
      class="opening"
      :aria-disabled="isUnavailable(opening.id) || undefined"
      :aria-keyshortcuts="`Alt+${index + 1}`"
      :title="isUnavailable(opening.id) ? 'No richness map of this group' : undefined"
      @mousedown.prevent
      @click="pick(opening.id)"
    >
      <span class="opening-icon"><PathIcon :path="opening.icon" /></span>
      <span class="opening-label">{{ opening.label }}</span>
      <span v-if="!isUnavailable(opening.id)" class="hint" aria-hidden="true">
        <KeyHint v-if="index === 0" keys="↵" />
        <template v-else><KeyHint :keys="modifier" /><KeyHint :keys="String(index + 1)" /></template>
      </span>
    </component>
  </div>
</template>

<style scoped>
.openings {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(4rem, 1fr));
  gap: 0.25rem;
  width: 100%;
}

.label {
  grid-column: 1 / -1;
  color: var(--text-subtle);
  font-size: 0.75rem;
}

.opening {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  min-height: 3.25rem;
  border-radius: var(--radius);
  color: var(--text);
  text-decoration: none;
}

.opening-icon {
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.opening-icon svg {
  width: 1.125rem;
  height: 1.125rem;
}

.opening-label {
  color: var(--text-muted);
  font-size: 0.6875rem;
  line-height: 1;
  white-space: nowrap;
}

/* Kept focusable, so its title can say why it does nothing. */
.opening[aria-disabled='true'] {
  cursor: default;
}

.opening[aria-disabled='true'] .opening-icon,
.opening[aria-disabled='true'] .opening-label {
  color: var(--text-subtle);
}

.opening[aria-disabled='true'] .opening-label {
  text-decoration: line-through;
}

.hint {
  display: none;
}

@media (min-width: 640px) {
  .openings {
    grid-template-columns: 1fr;
    gap: 0.125rem;
  }

  .label {
    padding-left: 0.625rem;
    line-height: 1.25rem;
  }

  .opening {
    flex-direction: row;
    gap: 0.625rem;
    min-height: 2rem;
    padding: 0 0.625rem;
  }

  .opening-icon {
    display: contents;
  }

  .opening-icon svg {
    width: 1rem;
    height: 1rem;
  }

  .opening-label {
    flex: 1;
    color: inherit;
    font-size: 0.875rem;
    line-height: 1.25rem;
    text-align: left;
  }
}

@media (min-width: 640px) and (pointer: coarse) {
  .opening {
    min-height: 2.75rem;
  }
}

@media (min-width: 640px) and (hover: hover) {
  .opening:not([aria-disabled='true']):hover {
    background: var(--surface-3);
  }

  .hint {
    display: flex;
    gap: 0.25rem;
  }
}
</style>
