<script setup lang="ts">
/** The truth about a name: the species behind it with its photo, or an admission that it was made up. */
import { computed, onMounted, useTemplateRef } from 'vue';

import LicenceBadge from '~/components/atoms/LicenceBadge.vue';
import ThumbImage from '~/components/atoms/ThumbImage.vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import type { UsableImage } from '~/lib/gbif';
import type { NameCard, Outcome } from '~/lib/real-or-ridiculous/game';
import { aboutPath } from '~/lib/species/links';

const { card, outcome } = defineProps<{
  card: NameCard;
  outcome: Outcome;
  photo: UsableImage | undefined;
  /** Whether the game ends here. */
  isOver: boolean;
}>();
defineEmits<{ next: [] }>();

const VERDICTS: Record<Outcome, string> = { right: 'Correct', wrong: 'Wrong', late: 'Too slow' };

const verdict = computed(() => `${VERDICTS[outcome]}. ${card.isReal ? 'It’s real.' : 'We made it up.'}`);
const nextButton = useTemplateRef('nextButton');

onMounted(() => nextButton.value?.focus({ preventScroll: true }));
</script>

<template>
  <div>
    <p class="verdict" :class="outcome" role="status">
      <UiIcon :name="outcome === 'right' ? 'check' : 'close'" />
      {{ verdict }}
    </p>
    <article class="card">
      <div v-if="card.isReal" class="picture">
        <template v-if="photo">
          <ThumbImage :key="photo.url" :image="photo" size="800x" :alt="card.name" class="photo" />
          <LicenceBadge
            :licence="photo.licence"
            :creator="photo.creator"
            :rights-holder="photo.rightsHolder"
            class="credit"
          />
        </template>
        <p v-else class="no-photo">No photo we’re allowed to show. You’ll have to trust us.</p>
      </div>
      <div class="words">
        <h2 class="name">{{ card.name }}</h2>
        <p v-if="card.isReal" class="sci-name">{{ card.scientificName }}</p>
        <p class="note">{{ card.note }}</p>
        <a v-if="card.isReal" :href="aboutPath(card.key)" target="_blank" class="map-link">
          See where it’s been found <UiIcon name="external" /><span class="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
    </article>
    <button ref="nextButton" type="button" class="game-button primary" @click="$emit('next')">
      {{ isOver ? 'See how you did' : 'Next name' }}
    </button>
  </div>
</template>

<style scoped>
.verdict {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  font-size: 1.125rem;
  font-weight: 500;
  color: var(--danger);
}

.verdict.right {
  color: var(--gain);
}

.card {
  margin: 0.75rem 0;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
}

.picture {
  position: relative;
  display: grid;
  place-items: center;
  height: clamp(9rem, 34dvh, 20rem);
  background: var(--photo-placeholder);
}

.photo {
  position: absolute;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.credit {
  position: absolute;
  right: 0.5rem;
  bottom: 0.5rem;
  max-width: calc(100% - 1rem);
}

.no-photo {
  padding: 1rem;
  color: var(--text-muted);
  text-align: center;
}

.words {
  padding: 1rem;
}

.name {
  font-size: 1.625rem;
  line-height: 1.15;
}

.note {
  margin-top: 0.5rem;
  line-height: 1.5;
}

.map-link {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  min-height: 2.75rem;
  color: var(--text-muted);
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 2px;
}

.map-link:hover {
  color: var(--accent);
}
</style>
