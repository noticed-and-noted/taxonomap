<script setup lang="ts">
/** Map setting: how sharp the map is drawn, as a row with the scales this screen can tell apart. */
import { useStore } from '@nanostores/vue';
import { computed, onMounted, ref } from 'vue';
import FieldRow from '~/components/atoms/FieldRow.vue';
import SegmentedControl from '~/components/atoms/SegmentedControl.vue';
import { $reading, renderScalesFor, setReading, type RenderScale, type RenderScaleOption } from '~/stores/reading';

const reading = useStore($reading);

/** Render scales this screen can tell apart; Max (3×) waits for mount, as the server can't know the screen. */
const renderScales = ref<RenderScaleOption[]>(renderScalesFor(2));
onMounted(() => (renderScales.value = renderScalesFor(window.devicePixelRatio)));

const scaleOptions = computed(() => renderScales.value.map((scale) => ({ value: scale.id, label: scale.label })));

/** The saved scale or, where this screen can't show it, the highest one it offers (which draws the same). */
const renderScale = computed({
  get: (): RenderScale =>
    renderScales.value.find((scale) => scale.id === reading.value.renderScale)?.id ?? renderScales.value[0]!.id,
  set: (scale: RenderScale) => setReading({ renderScale: scale }),
});
</script>

<template>
  <FieldRow v-if="renderScales.length > 1" label="Render scale" hint="Low runs smoother on older phones">
    <SegmentedControl v-model="renderScale" legend="Render scale" :options="scaleOptions" class="text-xs" />
  </FieldRow>
</template>
