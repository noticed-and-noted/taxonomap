<script setup lang="ts">
/** Reading setting: the page's text size, as a row with its three sizes in a segmented control. */
import { useStore } from '@nanostores/vue';
import { computed } from 'vue';
import FieldRow from '~/components/atoms/FieldRow.vue';
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import { $reading, setReading, TEXT_SIZES, type TextSize } from '~/stores/reading';

const SIZE_OPTIONS = TEXT_SIZES.map((size) => ({ value: size.id, label: size.label, spokenLabel: size.name }));

const reading = useStore($reading);
const textSize = computed({
  get: () => reading.value.textSize,
  set: (size: TextSize) => setReading({ textSize: size }),
});
</script>

<template>
  <FieldRow label="Text size">
    <SegmentedControl v-model="textSize" legend="Text size" :options="SIZE_OPTIONS" class="text-xs" />
  </FieldRow>
</template>
