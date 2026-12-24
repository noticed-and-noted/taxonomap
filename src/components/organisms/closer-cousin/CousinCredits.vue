<script setup lang="ts">
/** Who took the photos on show. In a line of their own: on a phone the photos are too small to hold a whole name. */
import { computed } from 'vue';
import { photoOf } from '~/lib/closer-cousin/photos';
import { labelOf, type SpeciesId } from '~/lib/closer-cousin/species';
import { LICENCE_URLS } from '~/lib/gbif/licence';

const props = defineProps<{ ids: readonly SpeciesId[] }>();

const credits = computed(() =>
  props.ids.flatMap((id) => {
    const photo = photoOf(id);
    return photo ? [{ id, creator: photo.creator, licence: photo.licence }] : [];
  }),
);
</script>

<template>
  <p class="text-xs text-subtle">
    Photos from iNaturalist:
    <span v-for="({ id, creator, licence }, index) in credits" :key="id">
      {{ labelOf(id) }} © {{ creator }}
      <a :href="LICENCE_URLS[licence]" target="_blank" rel="license noopener">{{ licence }}</a>
      <template v-if="index < credits.length - 1"> · </template>
    </span>
  </p>
</template>
