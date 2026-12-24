<script setup lang="ts">
/** What in the game is real, what is made up, and who drew and took what. */
import { computed } from 'vue';
import type { Wildlife } from '~/lib/rewild/types';
import type { Valley } from '~/lib/rewild/valleys';

const props = defineProps<{ valley: Valley; wildlife: Wildlife }>();

const backing = computed(() => {
  const links = props.wildlife.species.flatMap((species) => species.backing);
  return {
    all: links.length,
    exact: links.filter((kind) => kind === 'species').length,
    near: links.filter((kind) => kind === 'relative').length,
    none: links.filter((kind) => kind === 'none').length,
  };
});
/** Each artist once, with the licence of their work. */
const artists = computed(() => [
  ...new Map(props.wildlife.shapes.flatMap((shape) => (shape ? [[shape.credit, shape.licence] as const] : []))),
]);
</script>

<template>
  <div class="space-y-3 border-t border-border p-4 text-sm text-muted md:p-6">
    <p>
      <strong class="font-medium text-text">The real {{ valley.name }}.</strong> {{ valley.fact }}
      <a :href="valley.source.url" target="_blank" rel="noopener" class="underline hover:text-accent">{{
        valley.source.label
      }}</a>
    </p>
    <details>
      <summary class="cursor-pointer hover:text-accent">What is real, and what isn’t</summary>
      <div class="mt-2 space-y-2">
        <p>
          Every species here has been recorded within {{ valley.radiusKm }} km of the valley, in records shared through
          GBIF. Some are old, and some of those animals are gone from there today.
        </p>
        <p>
          Of the {{ backing.all }} feeding links, {{ backing.exact }} are on record in Global Biotic Interactions and
          {{ backing.near }} are between close relatives there. The other {{ backing.none }} come from general
          knowledge.
        </p>
        <p>
          The dead valley, the money, the speeds and the events are invented. Real valleys are slower, stranger and
          harder.
        </p>
        <p>
          Silhouettes from PhyloPic, simplified, by
          <template v-for="([artist, licence], index) in artists" :key="artist"
            ><template v-if="index">, </template
            ><a :href="licence" target="_blank" rel="license noopener" class="underline hover:text-accent">{{
              artist
            }}</a></template
          >. Photos from iNaturalist, each credited on its species’ page.
        </p>
      </div>
    </details>
  </div>
</template>
