import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/**
 * An element's content size in px as it changes, for charts drawn to fit it.
 * @returns `width` and `height`, 0 until it is mounted.
 */
export function useBoxSize(box: Readonly<Ref<HTMLElement | undefined>>) {
  const width = ref(0);
  const height = ref(0);
  let observer: ResizeObserver | undefined;

  onMounted(() => {
    observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      width.value = entry.contentRect.width;
      height.value = entry.contentRect.height;
    });
    if (box.value) observer.observe(box.value);
  });
  onBeforeUnmount(() => observer?.disconnect());

  return { width, height };
}
