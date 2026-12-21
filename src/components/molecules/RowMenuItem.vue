<script setup lang="ts">
/**
 * One item of an open row's actions menu: an icon and a label, with an optional `trailing` slot at the right (a chevron,
 * a status chip). A link when given an `href` (in a new tab when `isExternal`), else a button.
 */
import UiIcon, { type IconName } from '~/components/atoms/UiIcon.vue';

defineProps<{
  icon: IconName;
  href?: string | undefined;
  isExternal?: boolean;
}>();
</script>

<template>
  <component
    :is="href ? 'a' : 'button'"
    :href="href"
    :type="href ? undefined : 'button'"
    :target="isExternal ? '_blank' : undefined"
    :rel="isExternal ? 'noopener' : undefined"
    role="menuitem"
    class="flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm outline-none hover:bg-surface-3 focus-visible:bg-surface-3 max-md:h-11"
  >
    <UiIcon :name="icon" size="1rem" />
    <span class="flex-1"><slot /></span>
    <slot name="trailing" />
  </component>
</template>
