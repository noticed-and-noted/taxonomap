<script setup lang="ts">
/** A measured line's length, and each leg's when it has more than one. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import { lineText } from '~/lib/areas/words';
import type { LngLat } from '~/lib/gbif/params';
import { legEndName } from '~/lib/gis/naming';
import { $towns } from '~/stores/gis';

const props = defineProps<{ places: readonly LngLat[] }>();

const towns = useStore($towns);
const legs = computed(() => {
  const nameOf = (index: number) => legEndName(props.places[index]!, towns.value) ?? `Point ${index + 1}`;
  return props.places.slice(1).map((end, index) => ({
    name: `${nameOf(index)} to ${nameOf(index + 1)}`,
    length: lineText([props.places[index]!, end]),
  }));
});
</script>

<template>
  <section class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
    <div class="border-b border-border px-4 pt-3.5 pb-4">
      <p class="font-serif text-[1.75rem] leading-9 tabular-nums">{{ lineText(places) }}</p>
      <ol class="mt-2.5 text-[0.8125rem]">
        <li v-for="(leg, index) in legs" :key="index" class="flex justify-between gap-3 border-t border-border py-2">
          <span>{{ leg.name }}</span><span class="tabular-nums">{{ leg.length }}</span>
        </li>
      </ol>
    </div>
    <p class="px-4 py-3 text-xs leading-relaxed text-subtle">
      Distances follow the ground in straight lines between points, not roads.
    </p>
  </section>
</template>
