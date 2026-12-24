import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';
import { isShortcut, modifierKey } from '~/lib/shortcut-keys';

const SEARCH_KEY = 'k';

/**
 * Opens the search on ⌘K, or Ctrl K where there is no Command key, from anywhere on the page.
 * @returns The shortcut as a hint shows it; empty until mounted, as the server can't know the keyboard.
 */
export function useSearchShortcut(openSearch: () => void): Ref<string> {
  const hint = ref('');

  function onKeydown(event: KeyboardEvent) {
    if (!isShortcut(event, SEARCH_KEY)) return;
    // The browser's own Ctrl K searches the web from the address bar.
    event.preventDefault();
    openSearch();
  }

  onMounted(() => {
    const modifier = modifierKey();
    hint.value = modifier === '⌘' ? '⌘K' : `${modifier} K`;
    document.addEventListener('keydown', onKeydown);
  });
  onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));

  return hint;
}
