<script setup lang="ts" generic="Value extends string">
/**
 * A row of mutually exclusive options drawn as one pill (visually hidden radios in labels). One highlight sits
 * behind the selected option's text and slides across to the next one picked. The chosen option lifts to
 * `--surface-3` rather than filling with accent, which is kept for selection in lists, focus and the primary action.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

defineProps<{
  /** The group's name for screen readers. */
  legend: string;
  /** `spokenLabel` names an option whose text is a symbol ("A+" for Large). */
  options: readonly { value: Value; label: string; spokenLabel?: string }[];
}>();
const selected = defineModel<Value>({ required: true });

const root = ref<HTMLFieldSetElement>();
/** The highlight's place, in px from the control's padding edge. */
const highlight = ref({ left: 0, width: 0 });
/** Off until the first placement, so the highlight starts under its option instead of sliding in from the edge. */
const canSlide = ref(false);

/** Puts the highlight under the selected option. */
function placeHighlight() {
  const label = root.value?.querySelector<HTMLElement>('label.on');
  if (!label) return;
  highlight.value = { left: label.offsetLeft, width: label.offsetWidth };
}

/**
 * Puts the highlight in place at once, with no slide: the control showing (from inside a closed panel, say), fonts
 * loading or a bigger reading size aren't a new pick.
 */
function jumpHighlight() {
  canSlide.value = false;
  placeHighlight();
  requestAnimationFrame(() => (canSlide.value = true));
}

let resizeObserver: ResizeObserver | undefined;
onMounted(() => {
  jumpHighlight();
  resizeObserver = new ResizeObserver(jumpHighlight);
  if (root.value) resizeObserver.observe(root.value);
});
onBeforeUnmount(() => resizeObserver?.disconnect());
watch(selected, () => nextTick(placeHighlight));
</script>

<template>
  <fieldset ref="root" class="segmented">
    <legend class="sr-only">{{ legend }}</legend>
    <span
      class="highlight"
      :class="{ sliding: canSlide }"
      :style="{ width: `${highlight.width}px`, transform: `translateX(${highlight.left}px)` }"
      aria-hidden="true"
    ></span>
    <label v-for="option in options" :key="option.value" :class="{ on: selected === option.value }"
      ><input
        type="radio"
        class="sr-only"
        :aria-label="option.spokenLabel"
        :checked="selected === option.value"
        @change="selected = option.value"
      />{{ option.label }}</label
    >
  </fieldset>
</template>

<style scoped>
/* :where() on the base rules, so a parent's class overrides them whichever stylesheet loads last. */
:where(.segmented) {
  position: relative;
  display: inline-flex;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
  overflow: hidden;
}
:where(.segmented label) {
  position: relative;
  cursor: pointer;
  padding: calc(0.25rem + 2px) calc(0.625rem + 2px);
  color: var(--text-muted);
  transition: color var(--dur) var(--ease);
}
@media (pointer: coarse) {
  :where(.segmented label) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 2.75rem;
  }
}
.segmented label:hover {
  color: var(--text);
}
.segmented label.on {
  color: var(--text);
}
/* Behind the labels, filling the picked option's whole slot; the control's rounded, clipped edge shapes the ends. */
.highlight {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  background: var(--surface-3);
}
.highlight.sliding {
  transition:
    transform var(--dur) var(--ease),
    width var(--dur) var(--ease);
}
.segmented label:has(:focus-visible) {
  outline: 2px solid var(--focus);
  outline-offset: -2px;
}
</style>
