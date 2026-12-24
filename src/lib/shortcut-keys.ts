/** The keyboard's shortcut modifiers: Command and Option on Apple devices, Control and Alt elsewhere. */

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

/** The modifier for numbered choices, as a key hint shows it. Command and Control with a number switch browser tabs. */
export const choiceModifierKey = (): string => (isAppleKeyboard() ? '⌥' : 'Alt');

const DIGIT_CODE = /^(?:Digit|Numpad)([1-9])$/;

/** The number of the choice an event asks for (Option or Alt and a number key, nothing else held), or null. */
export function choiceNumber({ altKey, metaKey, ctrlKey, shiftKey, code }: KeyboardEvent): number | null {
  if (!altKey || metaKey || ctrlKey || shiftKey) return null;
  // By the key's place, as Option turns what a number key types into a symbol.
  const digit = DIGIT_CODE.exec(code)?.[1];
  return digit === undefined ? null : Number(digit);
}
