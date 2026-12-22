<script setup lang="ts">
/** About's Relatives tab: the most recorded other species in the genus, each opening its own About. */
import { computed } from 'vue';
import ListRow from '~/components/atoms/ListRow.vue';
import ListSection from '~/components/atoms/ListSection.vue';
import SpeciesThumb from '~/components/molecules/SpeciesThumb.vue';
import { useLeadPhotos } from '~/composables/useLeadPhotos';
import { compact } from '~/lib/format';
import type { SiblingSpecies, SpeciesData } from '~/lib/species/data';
import { aboutPath } from '~/lib/species/links';

const props = defineProps<{ data: SpeciesData }>();

const genus = computed(() => props.data.classification.find((taxon) => taxon.rank === 'GENUS')?.name);

const taxa = props.data.siblings.map((sibling) => ({ key: sibling.key, rank: 'SPECIES' as const }));
const { images, commonNames, isPending } = useLeadPhotos(() => taxa);

const nameOf = (sibling: SiblingSpecies) =>
  commonNames.value.get(sibling.key) ?? sibling.commonName ?? sibling.scientificName;

/** The photo's licence and creator, as its thumbnail has no room for them. */
function creditOf(sibling: SiblingSpecies): string | null {
  const image = images.value.get(sibling.key);
  if (!image) return null;
  const creator = image.creator ?? image.rightsHolder;
  return creator ? `${image.licence} © ${creator}` : image.licence;
}
</script>

<template>
  <div class="px-2 pb-4">
    <ListSection :title="`Other species in ${genus}`" detail="by records" heading-tag="h3" />
    <ul>
      <li v-for="sibling in data.siblings" :key="sibling.key">
        <ListRow as="a" :href="aboutPath(sibling.key)">
          <template #leading>
            <SpeciesThumb
              class="size-12"
              :image="images.get(sibling.key)"
              :pending="isPending(sibling.key)"
              :name="nameOf(sibling)"
            />
          </template>
          <span :class="{ 'sci-name': nameOf(sibling) === sibling.scientificName }">{{ nameOf(sibling) }}</span>
          <template #subtitle>
            <span v-if="nameOf(sibling) !== sibling.scientificName" class="sci-name block truncate">{{
              sibling.scientificName
            }}</span>
            <span v-if="creditOf(sibling)" class="block truncate text-[0.6875rem]">{{ creditOf(sibling) }}</span>
          </template>
          <template #trailing>{{ compact(sibling.count) }}<span class="sr-only"> records</span></template>
        </ListRow>
      </li>
    </ul>
  </div>
</template>
