<script setup lang="ts">
/**
 * The How filter's one search band, for publishers or recorders: a dropdown at the band's end picks which it searches.
 * Both pickers' picks stay listed under it, whichever is being searched.
 */
import { ref } from 'vue';
import ChoiceMenu, { type MenuChoice } from '~/components/molecules/ChoiceMenu.vue';
import PublisherPicker from './PublisherPicker.vue';
import RecorderPicker from './RecorderPicker.vue';

type Source = 'publisher' | 'recorder';

const SOURCES: MenuChoice<Source>[] = [
  { value: 'publisher', label: 'Publisher' },
  { value: 'recorder', label: 'Recorder' },
];

const source = ref<Source>('publisher');
const sourceLabel = (value: Source) => SOURCES.find((choice) => choice.value === value)!.label;
</script>

<template>
  <div class="flex flex-col">
    <PublisherPicker :is-search-shown="source === 'publisher'">
      <template #scope>
        <ChoiceMenu
          v-model="source"
          :label="`Search for: ${sourceLabel(source)}`"
          :text="sourceLabel(source)"
          :choices="SOURCES"
        />
      </template>
    </PublisherPicker>
    <RecorderPicker :is-search-shown="source === 'recorder'">
      <template #scope>
        <ChoiceMenu
          v-model="source"
          :label="`Search for: ${sourceLabel(source)}`"
          :text="sourceLabel(source)"
          :choices="SOURCES"
        />
      </template>
    </RecorderPicker>
  </div>
</template>
