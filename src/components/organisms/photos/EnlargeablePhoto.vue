<script setup lang="ts">
/**
 * A species' photo as a button that opens it bigger in the lightbox, with the house photo hover: a frame and a slight
 * zoom. Size and place it with classes, which go on the button.
 */
import { ref } from 'vue';
import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import type { UsableImage } from '~/lib/gbif';
import type { PhotoTaxon } from '~/lib/photos/taxon-photos';
import PhotoLightbox from './PhotoLightbox.vue';

defineOptions({ inheritAttrs: false });

defineProps<{
  image: UsableImage;
  /** The species' name, for the button's label and the lightbox's caption. */
  name: string;
  /** The taxon pictured, so the lightbox can show all its photos. */
  taxon: PhotoTaxon;
}>();

const lightbox = ref<InstanceType<typeof PhotoLightbox>>();
</script>

<template>
  <button
    v-bind="$attrs"
    type="button"
    class="thumb cursor-zoom-in rounded-sm"
    :aria-label="`Enlarge photo of ${name}`"
    @click="lightbox?.open(0)"
  >
    <SpeciesThumb :image="image" :pending="false" :name="name" class="block size-full" />
  </button>
  <PhotoLightbox ref="lightbox" :images="[image]" :name="name" :taxon="taxon" />
</template>

<style scoped>
.thumb :deep(img) {
  transition: transform var(--dur-fast) var(--ease);
}

.thumb:hover {
  box-shadow: 0 0 0 1px var(--border-strong);
}

.thumb:hover :deep(img) {
  transform: scale(1.1);
}

.thumb:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
</style>
