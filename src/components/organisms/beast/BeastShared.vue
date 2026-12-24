<script setup lang="ts">
/** What a shared link opens on: the friend's beast, before the form asks for the visitor's own. */
import { onMounted, shallowRef } from 'vue';
import LicenceBadge from '~/components/atoms/LicenceBadge.vue';
import { useLatestLoad } from '~/composables/useLatestLoad';
import { loadSharedBeast, type SharedBeast } from '~/lib/beast/shared';
import { withArticle } from '~/lib/beast/words';
import { photoCrossOrigin, thumbnailUrl } from '~/lib/gbif';

const props = defineProps<{ speciesKey: number }>();

const shared = shallowRef<SharedBeast | null>(null);
// A link to a species GBIF doesn't have, or a failed load, leaves just the form: the visitor came to play.
const { run } = useLatestLoad();

onMounted(() =>
  run(async (signal) => {
    const loaded = await loadSharedBeast(props.speciesKey, signal);
    if (!signal.aborted) shared.value = loaded;
  }),
);
</script>

<template>
  <div v-if="shared" class="mb-6 overflow-hidden rounded-lg border border-border bg-surface sm:flex">
    <div v-if="shared.photo" class="relative sm:w-1/2">
      <img
        class="h-56 w-full object-cover"
        :src="thumbnailUrl(shared.photo, '800x')"
        :crossorigin="photoCrossOrigin(thumbnailUrl(shared.photo, '800x'))"
        :alt="shared.species.name"
        data-hide-on-error
      />
      <LicenceBadge
        class="absolute bottom-2 left-2"
        :licence="shared.photo.licence"
        :creator="shared.photo.creator"
        :rights-holder="shared.photo.rightsHolder"
      />
    </div>
    <div class="flex-1 p-4">
      <h2 class="font-display text-xl">
        Your friend’s beast is
        <span :class="{ 'sci-name': shared.species.isScientific }">{{ withArticle(shared.species) }}</span>
      </h2>
      <p class="mt-2 text-sm text-muted">{{ shared.species.kind }} · {{ shared.species.rarity }}</p>
      <p class="mt-3">What’s yours?</p>
    </div>
  </div>
</template>
