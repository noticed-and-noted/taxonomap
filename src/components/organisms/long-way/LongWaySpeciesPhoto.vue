<script setup lang="ts">
/** A species' photo, with its credit as a tip; its initials if it has none. */
import { computed } from 'vue';
import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import { attribution, parseLicence, type InatImage } from '~/lib/gbif';
import type { Species } from '~/lib/long-way/types';

const props = defineProps<{ species: Species }>();

const image = computed((): InatImage | undefined => {
  const { photo } = props.species;
  const licence = parseLicence(photo?.licence);
  if (!photo || !licence) return undefined;
  const photoId = Number(/photos\/(\d+)\//.exec(photo.url)?.[1]);
  return { source: 'inat', photoId, url: photo.url, creator: photo.credit, licence };
});
</script>

<template>
  <SpeciesThumb
    :image="image"
    :pending="false"
    :name="species.english"
    :title="image && `${species.english}: ${attribution(image)}`"
  />
</template>
