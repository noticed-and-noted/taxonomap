import { useStore } from '@nanostores/vue';
import { computed, type WritableComputedRef } from 'vue';

import type { RememberedChoice } from '~/stores/remembered-choice';

/**
 * A remembered choice as a ref to bind a control to: setting it remembers the pick.
 * @param fallback What it reads until anything is picked.
 */
export function useRememberedChoice<Name extends string>(
  choice: RememberedChoice<Name>,
  fallback: Name,
): WritableComputedRef<Name> {
  const picked = useStore(choice.$choice);
  return computed<Name>({ get: () => (picked.value as Name | null) ?? fallback, set: choice.choose });
}
