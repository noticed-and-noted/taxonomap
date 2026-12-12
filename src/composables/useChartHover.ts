/** Hover state for a chart whose parts each show a tooltip and dim the others. */
import { ref } from 'vue';

/** The hovered part and where its tip is anchored, in viewport pixels. */
export interface ChartHover {
  x: number;
  y: number;
  index: number;
}

/** Tracks which part of a chart is hovered (or tapped), for a ChartTip and for dimming the rest. */
export function useChartHover() {
  const hover = ref<ChartHover | null>(null);

  /** Shows the tip for part `index`, above the element the handler is on. */
  function show(event: PointerEvent, index: number): void {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    showAt({ x: box.left + box.width / 2, y: box.top }, index);
  }

  /** Shows the tip for part `index` above a viewport point. */
  function showAt(anchor: { x: number; y: number }, index: number): void {
    hover.value = { ...anchor, index };
  }

  /** Clears the hover, except on touch: lifting a finger fires pointerleave, and the tip stays until ChartTip dismisses it. */
  function leave(event: PointerEvent): void {
    if (event.pointerType !== 'touch') hover.value = null;
  }

  /** Whether another part is hovered, so this one should fade. */
  function isDimmed(index: number): boolean {
    return hover.value !== null && hover.value.index !== index;
  }

  /** Drops the hover, for ChartTip's dismiss. */
  function clear(): void {
    hover.value = null;
  }

  return { hover, show, showAt, leave, clear, isDimmed };
}
