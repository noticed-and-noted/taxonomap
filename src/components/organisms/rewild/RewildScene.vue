<script setup lang="ts">
/** The living valley, drawn on a canvas. Tapping something picks its species out; the lists say the same in words. */
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { readColours, type ValleyColours } from '~/lib/rewild/colours';
import type { Year } from '~/lib/rewild/ecology';
import { livingIn } from '~/lib/rewild/game';
import { drawScene, easeYear, setStage, speciesAt, type Sprite } from '~/lib/rewild/scene';
import type { Wildlife } from '~/lib/rewild/types';
import type { Valley } from '~/lib/rewild/valleys';

const props = defineProps<{ valley: Valley; wildlife: Wildlife; year: Year; picked: number | null }>();
const emit = defineEmits<{ pick: [place: number | null] }>();

/** The share of the way to the new year covered in each second. */
const EASE_PER_SECOND = 4;
const LONGEST_FRAME = 0.1;
const FRAME_SECONDS = 1 / 30;
const MOST_PIXELS_PER_PIXEL = 2;

const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const stage = computed(() => setStage(props.valley, props.wildlife.species, props.wildlife.shapes));
const label = computed(() => {
  const count = livingIn(props.year);
  return `${props.valley.name}: ${count === 0 ? 'bare ground, with nothing living on it' : `${count} species living there`}`;
});

const size = ref({ width: 0, height: 0 });
let shown = props.year;
let sprites: Sprite[] = [];
let colours: ValleyColours;
let frame = 0;
let time = 0;
let last = 0;
const stillness = window.matchMedia('(prefers-reduced-motion: reduce)');

function paint(): void {
  const pen = canvas.value?.getContext('2d');
  if (!pen || !size.value.width) return;
  const density = Math.min(MOST_PIXELS_PER_PIXEL, window.devicePixelRatio);
  pen.setTransform(density, 0, 0, density, 0, 0);
  sprites = drawScene(pen, stage.value, { year: shown, time, picked: props.picked }, colours, size.value);
}

function tick(now: number): void {
  frame = requestAnimationFrame(tick);
  const passed = Math.min(LONGEST_FRAME, (now - last) / 1000);
  if (passed < FRAME_SECONDS) return;
  last = now;
  time += passed;
  shown = easeYear(shown, props.year, Math.min(1, passed * EASE_PER_SECOND));
  paint();
}

/** Runs the animation, or draws a single still picture for those who prefer less motion. */
function run(): void {
  cancelAnimationFrame(frame);
  if (stillness.matches) {
    shown = props.year;
    paint();
  } else frame = requestAnimationFrame(tick);
}

function readTheme(): void {
  colours = readColours(getComputedStyle(document.documentElement));
  if (stillness.matches) paint();
}

const sizes = new ResizeObserver(([entry]) => {
  const { width, height } = entry!.contentRect;
  const density = Math.min(MOST_PIXELS_PER_PIXEL, window.devicePixelRatio);
  Object.assign(canvas.value!, { width: width * density, height: height * density });
  size.value = { width, height };
  paint();
});

onMounted(() => {
  readTheme();
  sizes.observe(canvas.value!);
  document.addEventListener('themechange', readTheme);
  stillness.addEventListener('change', run);
  run();
});
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  sizes.disconnect();
  document.removeEventListener('themechange', readTheme);
  stillness.removeEventListener('change', run);
});
watch(
  () => [props.year, props.picked],
  () => stillness.matches && run(),
);
watch(stage, () => {
  shown = props.year;
  run();
});

function pickAt(event: MouseEvent): void {
  emit('pick', speciesAt(sprites, event.offsetX, event.offsetY));
}
</script>

<template>
  <!-- Pointer only: every species is also a button in the list beside it. -->
  <canvas ref="canvas" class="block size-full cursor-pointer" role="img" :aria-label="label" @click="pickAt" />
</template>
