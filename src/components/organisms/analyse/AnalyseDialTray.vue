<script setup lang="ts">
/**
 * Analyse's timeline on phones while the panel is closed: a strip on top of the bottom row holding Play, a dial of the
 * view's steps (Migration's months, looping round, or Spread's years) that slides under a fixed marker, each step one
 * line as long as its value, and the picked step's value read out at the right. A line picks its step, and the dial
 * can be dragged or flicked round (useDialSpin).
 */
import { useStore } from '@nanostores/vue';
import { computed, ref, watch } from 'vue';
import UiIcon from '~/components/atoms/UiIcon.vue';
import type { AnalysePlayback } from '~/composables/useAnalysePlayback';
import { useDialSpin } from '~/composables/useDialSpin';
import { useMigrationMeasure } from '~/composables/useMigrationMeasure';
import { useSpreadMeasure } from '~/composables/useSpreadMeasure';
import { migrationReadout, spreadReadout } from '~/lib/analyse/effort';
import { wrapStep } from '~/lib/analyse/timeline';
import { MONTH_NAMES, MONTHS } from '~/lib/format';
import { $analyseGroup, $analyseMonth, $analyseYear } from '~/stores/analyse';
import { $spreadRange, $spreadYear } from '~/stores/spread';

/** The width each step takes on the dial. */
const STEP_PX = 56;
/** Steps drawn either side of the marker: enough to reach past the faded edges on a wide phone. */
const STEPS_EACH_SIDE = 5;
/** A step's line: a sliver for nothing, the longest for the peak. */
const LINE_MIN_PX = 2;
const LINE_MAX_PX = 20;

/** One step on the dial: its short label, its name for screen readers and its value. */
interface DialStep {
  label: string;
  name: string;
  value: number;
}

const props = defineProps<{ playback: AnalysePlayback }>();

const month = useStore($analyseMonth);
const year = useStore($spreadYear);
const range = useStore($spreadRange);
const group = useStore($analyseGroup);
const migration = useMigrationMeasure();
const spread = useSpreadMeasure();

const isMonths = computed(() => props.playback.unit.value === 'month');

const steps = computed<DialStep[]>(() => {
  if (isMonths.value) {
    return migration.values.value.map((value, index) => ({ label: MONTHS[index]!, name: MONTH_NAMES[index]!, value }));
  }
  const bars = spread.spreadBars.value?.bars ?? [];
  return bars.map((bar) => ({ label: String(bar.year), name: String(bar.year), value: bar.value }));
});

const currentIndex = computed(() => (isMonths.value ? month.value - 1 : year.value - range.value[0]));

/**
 * The dial's position in steps, counted on past the year's end rather than wrapped, so December to January slides on
 * a step instead of back across the year.
 */
const position = ref(currentIndex.value);

/** The step a slot on the dial shows: round the loop for months, the slot itself for years. */
const indexOfSlot = (slot: number) => (isMonths.value ? wrapStep(slot, 0, 0, MONTHS.length - 1) : slot);

/** The slot nearest `reference` that shows the step at `index`, so the dial takes the short way round. */
function nearestSlot(index: number, reference: number): number {
  if (!isMonths.value) return index;
  const half = MONTHS.length / 2;
  const offset = wrapStep(index - indexOfSlot(reference), half, 0, MONTHS.length - 1) - half;
  return reference + offset;
}

/** Moves the dial to a slot and picks the step it shows. */
function pickSlot(slot: number) {
  position.value = slot;
  const index = indexOfSlot(slot);
  if (isMonths.value) $analyseMonth.set(index + 1);
  else $analyseYear.set(range.value[0] + index);
}

// Playback and the panel move the step without the dial: it follows, the short way round.
watch([() => props.playback.unit.value, currentIndex], ([unit, next], [previousUnit]) => {
  position.value = unit === previousUnit ? nearestSlot(next, position.value) : next;
});

const spin = useDialSpin({
  stepPx: STEP_PX,
  position,
  clampPosition: (shown) => (isMonths.value ? shown : Math.min(steps.value.length - 1, Math.max(0, shown))),
  pickSlot,
  onDragStart: () => {
    if (props.playback.isPlaying.value) props.playback.toggle();
  },
});

/** The steps in reach of the marker, each at its place on the dial with its line's height. */
const visibleSteps = computed(() => {
  const count = steps.value.length;
  if (count === 0) return [];
  const peak = Math.max(Number.MIN_VALUE, ...steps.value.map((step) => step.value));
  const visible = [];
  for (let offset = -STEPS_EACH_SIDE; offset <= STEPS_EACH_SIDE; offset++) {
    const slot = Math.round(spin.shownPosition.value) + offset;
    const index = indexOfSlot(slot);
    const step = steps.value[index];
    if (!step) continue;
    const lineHeight = LINE_MIN_PX + Math.round((step.value / peak) * (LINE_MAX_PX - LINE_MIN_PX));
    visible.push({ ...step, slot, index, lineHeight, isCurrent: index === currentIndex.value });
  }
  return visible;
});

/** A step's value in words, for its line's label. */
const valueText = (value: number) => (isMonths.value ? migration.valueText(value) : spread.valueText(value));

/** The picked step's value, compact over its unit; null while the values load. */
const readout = computed(() => {
  const groupName = group.value?.name ?? 'group';
  if (isMonths.value) {
    const value = migration.monthValue.value;
    return value === undefined ? null : migrationReadout(migration.months.value?.measure ?? 'none', groupName, value);
  }
  const current = spread.current.value;
  return current ? spreadReadout(spread.measure.value, groupName, current.value, current.fresh) : null;
});
</script>

<template>
  <div
    role="group"
    aria-label="Timeline"
    data-tour="analyse-player"
    class="dial-tray flex items-center gap-3 border-t border-border bg-surface px-3 py-2"
  >
    <button
      type="button"
      class="grid size-11 shrink-0 place-items-center rounded-md bg-accent text-accent-contrast"
      :aria-label="playback.isPlaying.value ? 'Pause' : 'Play'"
      @click="playback.toggle"
    >
      <UiIcon :name="playback.isPlaying.value ? 'pause' : 'play'" class="size-5" />
    </button>

    <!-- Clipped, not hidden: a focused step would otherwise scroll the dial off its marker. -->
    <div
      class="dial relative h-11 min-w-0 flex-1 overflow-clip"
      @pointerdown="spin.onPointerDown"
      @pointermove="spin.onPointerMove"
      @pointerup="spin.onPointerUp"
      @pointercancel="spin.onPointerUp"
    >
      <div
        class="dial-strip absolute inset-y-0 left-1/2"
        :class="{ dragging: spin.isDragging.value, settling: spin.isSettling.value }"
        :style="{ translate: `${-(spin.shownPosition.value + 0.5) * STEP_PX}px 0` }"
        @transitionend="spin.onSettled"
      >
        <button
          v-for="step in visibleSteps"
          :key="step.slot"
          type="button"
          class="absolute top-0 flex h-11 flex-col items-center justify-end gap-1"
          :style="{ left: `${step.slot * STEP_PX}px`, width: `${STEP_PX}px` }"
          :aria-label="`${step.name}, ${valueText(step.value)}`"
          :aria-pressed="step.isCurrent"
          @click="pickSlot(step.slot)"
        >
          <span
            class="block w-0.5 rounded-full"
            :class="step.isCurrent ? 'bg-accent' : 'bg-[var(--ramp-4)]'"
            :style="{ height: `${step.lineHeight}px` }"
          />
          <span
            class="leading-[0.875rem] tabular-nums"
            :class="step.isCurrent ? 'text-[0.8125rem] text-accent' : 'text-[0.6875rem] text-subtle'"
          >
            {{ step.label }}
          </span>
        </button>
      </div>
      <!-- The marker: whatever sits under it is the step showing. -->
      <svg viewBox="0 0 10 6" class="absolute left-1/2 top-0 h-1.5 w-2.5 -translate-x-1/2" aria-hidden="true">
        <path d="M0 0h10L5 6z" fill="var(--accent)" />
      </svg>
    </div>

    <div class="flex min-w-12 shrink-0 flex-col items-end" aria-live="polite">
      <template v-if="readout">
        <span class="font-display text-lg font-semibold leading-tight tabular-nums">{{ readout.amount }}</span>
        <span class="max-w-28 truncate text-[0.6875rem] text-muted">{{ readout.unit }}</span>
      </template>
    </div>
  </div>
</template>

<style scoped>
/* The steps fade out towards the dial's ends, so it reads as a strip running on past the tray. */
.dial {
  /* A sideways drag spins the dial; an up and down one is left to the page. */
  touch-action: pan-y;
  cursor: grab;
  user-select: none;
  mask-image: linear-gradient(90deg, transparent, black 22%, black 78%, transparent);
}
.dial-strip {
  transition: translate var(--dur) var(--ease);
}
/* Under a finger the dial moves with it, not after it. */
.dial-strip.dragging {
  transition: none;
}
/* A flick coasts to a stop, slowing as it goes. */
.dial-strip.settling {
  transition-duration: calc(2 * var(--dur-slow));
  transition-timing-function: cubic-bezier(0.1, 0.6, 0.2, 1);
}
.dial button:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}
</style>
