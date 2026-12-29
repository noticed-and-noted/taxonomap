<script setup lang="ts">
/** A year's figures against a usual one's, a row each, with the change marked by an arrow and its colour. */
import SkeletonBlock from '~/components/atoms/SkeletonBlock.vue';
import type { AgainstUsual } from '~/lib/gis/figures';
import { changeText, usualYearsText } from '~/lib/gis/words';
import { full } from '~/lib/format';

export interface CompareRow {
  label: string;
  /** Undefined while it loads. */
  figure: AgainstUsual | undefined;
}

defineProps<{ year: number; rows: readonly CompareRow[] }>();

const COLOURS = { up: 'text-gain', down: 'text-danger', none: 'text-subtle' } as const;
</script>

<template>
  <table class="w-full table-fixed text-[0.8125rem] leading-[1.0625rem] tabular-nums">
    <colgroup>
      <col />
      <col class="w-17" />
      <col class="w-17" />
      <col class="w-18" />
    </colgroup>
    <thead class="text-xs text-subtle">
      <tr class="h-5">
        <th scope="col" class="text-left font-normal">Usual: {{ usualYearsText(year) }}</th>
        <th scope="col" class="text-right font-normal">{{ year }}</th>
        <th scope="col" class="text-right font-normal">Usual</th>
        <th scope="col" class="text-right font-normal">Change</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="{ label, figure } in rows" :key="label" class="h-8.5 border-t border-border">
        <th scope="row" class="text-left font-normal">{{ label }}</th>
        <template v-if="figure">
          <td class="text-right">{{ full(figure.value) }}</td>
          <td class="text-right text-muted">{{ full(Math.round(figure.usual)) }}</td>
          <td class="text-right" :class="COLOURS[changeText(figure).direction]">
            <span aria-hidden="true">{{ changeText(figure).text }}</span>
            <span class="sr-only">{{ changeText(figure).spoken }}</span>
          </td>
        </template>
        <td v-else colspan="3"><SkeletonBlock height="0.875rem" :label="`Loading ${label}`" /></td>
      </tr>
    </tbody>
  </table>
</template>
