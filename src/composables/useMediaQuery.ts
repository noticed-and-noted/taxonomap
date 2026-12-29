/** Whether a media query matches, as the window changes. */
import { onScopeDispose, ref, type Ref } from 'vue';

/** @param query One of `~/lib/breakpoints`. */
export function useMediaQuery(query: string): Readonly<Ref<boolean>> {
  const media = window.matchMedia(query);
  const isMatching = ref(media.matches);
  const update = () => (isMatching.value = media.matches);
  media.addEventListener('change', update);
  onScopeDispose(() => media.removeEventListener('change', update));
  return isMatching;
}
