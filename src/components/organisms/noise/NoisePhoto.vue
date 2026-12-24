<script setup lang="ts">
/** The culprit's photo, with its credit. The round works without one, so a failed lookup just leaves it out. */
import { onBeforeUnmount, onMounted, shallowRef } from 'vue';
import ThumbImage from '~/components/atoms/ThumbImage.vue';
import type { UsableImage } from '~/lib/gbif';
import { LICENCE_URLS } from '~/lib/gbif/licence';
import type { Noise } from '~/lib/noise/types';
import { leadPhoto } from '~/lib/photos/taxon-photos';

const props = defineProps<{ noise: Noise }>();

const photo = shallowRef<UsableImage>();
const controller = new AbortController();

onMounted(async () => {
  const taxon = { key: props.noise.taxonKey, rank: 'SPECIES' as const };
  photo.value = await leadPhoto(taxon, { signal: controller.signal }).catch(() => undefined);
});
onBeforeUnmount(() => controller.abort());
</script>

<template>
  <figure v-if="photo" class="w-32 flex-none sm:w-44">
    <ThumbImage
      :image="photo"
      :alt="noise.name"
      class="aspect-[4/3] w-full rounded-lg object-cover"
      @broken="photo = undefined"
    />
    <figcaption class="mt-1 text-[0.6875rem] text-subtle [overflow-wrap:anywhere]">
      Photo · <a :href="LICENCE_URLS[photo.licence]" target="_blank" rel="license noopener">{{ photo.licence }}</a>
      <template v-if="photo.creator ?? photo.rightsHolder"> · © {{ photo.creator ?? photo.rightsHolder }}</template>
    </figcaption>
  </figure>
</template>
