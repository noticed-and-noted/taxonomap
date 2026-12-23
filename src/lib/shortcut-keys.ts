/** The keyboard's shortcut modifier: Command on Apple devices, Control elsewhere. */

/** Whether shortcuts use Command here. */
export const isAppleKeyboard = (): boolean =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** The modifier as a key hint shows it. */
export const modifierKey = (): string => (isAppleKeyboard() ? '⌘' : 'Ctrl');

/** Whether an event is the shortcut for `key`: the modifier and nothing else held with it. */
export function isShortcut(event: KeyboardEvent, key: string): boolean {
  const { metaKey, ctrlKey, shiftKey, altKey } = event;
  const isModified = isAppleKeyboard() ? metaKey && !ctrlKey : ctrlKey && !metaKey;
  return isModified && !shiftKey && !altKey && event.key.toLowerCase() === key;
}
