/** Draws only the rows in view of a long list whose rows are all one height. */
import { computed, onScopeDispose, ref, watch, type Ref } from 'vue';

/** Rows drawn past each edge, so a quick scroll finds them there. */
const SPARE_ROWS = 8;

/**
 * @param scroller The box that scrolls.
 * @param count How many rows there are.
 * @param rowHeight Their height in px.
 * @returns The range to draw, the space to leave above and below it, and `update` for the box's scroll event.
 */
export function useFixedRows(scroller: Readonly<Ref<HTMLElement | null>>, count: () => number, rowHeight: number) {
  const top = ref(0);
  const height = ref(0);

  function update() {
    top.value = scroller.value!.scrollTop;
    height.value = scroller.value!.clientHeight;
  }

  const observer = new ResizeObserver(update);
  watch(scroller, (box) => {
    observer.disconnect();
    if (box) observer.observe(box);
  });
  onScopeDispose(() => observer.disconnect());

  const first = computed(() => Math.max(0, Math.floor(top.value / rowHeight) - SPARE_ROWS));
  const last = computed(() => Math.min(count(), Math.ceil((top.value + height.value) / rowHeight) + SPARE_ROWS));
  const above = computed(() => first.value * rowHeight);
  const below = computed(() => (count() - last.value) * rowHeight);
  return { first, last, above, below, update };
}
