<script setup lang="ts">
/** A species' photo filling its box: "You" in place of one for the player, and initials where a photo won't load. */
import { computed, ref, watch } from 'vue';
import ThumbImage from '~/components/atoms/ThumbImage.vue';
import { photoOf } from '~/lib/closer-cousin/photos';
import { labelOf, type SpeciesId } from '~/lib/closer-cousin/species';
import { initials } from '~/lib/format';

const props = defineProps<{ id: SpeciesId }>();

const photo = computed(() => photoOf(props.id));
const isBroken = ref(false);
watch(
  () => props.id,
  () => (isBroken.value = false),
);
</script>

<template>
  <span class="cousin-photo" :class="{ you: id === 'you' }" aria-hidden="true">
    <ThumbImage
      v-if="photo && !isBroken"
      :key="id"
      :image="photo"
      size="400x"
      alt=""
      class="size-full object-cover"
      @broken="isBroken = true"
    />
    <span v-else class="stand-in">{{ id === 'you' ? 'You' : initials(labelOf(id)) }}</span>
  </span>
</template>

<style scoped>
.cousin-photo {
  display: grid;
  place-items: center;
  overflow: hidden;
  background: var(--photo-placeholder);
  color: var(--text-subtle);
  container-type: size;
}

/* Sized to the box: the same tile is a whole choice and a 36 px thumbnail. */
.stand-in {
  font-family: var(--font-serif);
  font-size: 34cqmin;
  font-weight: 600;
}

.you {
  background: var(--accent-soft);
  color: var(--accent);
}
</style>
