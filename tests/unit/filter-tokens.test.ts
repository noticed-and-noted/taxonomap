// @vitest-environment jsdom
/** The filter summary's tokens: a row per set group, taxa before What's pills, and focus kept as values go. */
import { atom } from 'nanostores';
import { effectScope, ref } from 'vue';
import { filtersText, removeKeepingFocus, useFilterTokens } from '~/components/organisms/filters/useFilterTokens';

const stores = vi.hoisted(() => ({ removedTaxa: [] as number[] }));

vi.mock('~/stores/filters', async (original) => ({
  ...(await original<typeof import('~/stores/filters')>()),
  $filterPills: atom([
    { id: '0-0', text: 'Has photo', group: 'what', clear: () => undefined },
    { id: '1-0', text: '1990 to 2000', group: 'when', clear: () => undefined },
  ]),
}));
vi.mock('~/stores/taxon', () => ({
  TAXON_GROUPS: [],
  $taxa: atom([
    { key: 212, scientificName: 'Aves', commonName: 'Birds', rank: 'CLASS' },
    { key: 5, scientificName: 'Fungi', rank: 'KINGDOM', loading: true },
  ]),
  removeTaxon: (key: number) => stores.removedTaxa.push(key),
}));

/** A list of cross buttons, as the summary draws them. */
function crossList(count: number) {
  const list = document.createElement('ul');
  for (let index = 0; index < count; index++) {
    const cross = document.createElement('button');
    cross.className = 'token-x';
    list.append(cross);
  }
  document.body.append(list);
  return { root: ref<HTMLElement | undefined>(list), crosses: [...list.querySelectorAll('button')] };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('useFilterTokens', () => {
  it('lists a row per set group, with What’s taxa before its pills', () => {
    const scope = effectScope();
    const { groupRows } = scope.run(() => useFilterTokens())!;

    const rows = groupRows.value.map((row) => [row.group.id, row.tokens.map((token) => token.text)]);
    expect(rows).toEqual([
      ['what', ['Birds', 'Fungi', 'Has photo']],
      ['when', ['1990 to 2000']],
    ]);
    scope.stop();
  });

  it('italicises a taxon with no common name, marks it loading, and removes it by key', () => {
    const scope = effectScope();
    const { groupRows } = scope.run(() => useFilterTokens())!;

    const fungi = groupRows.value[0]!.tokens[1]!;
    expect(fungi).toMatchObject({ isScientific: true, isLoading: true });
    fungi.remove();
    expect(stores.removedTaxa).toEqual([5]);
    scope.stop();
  });

  it('counts filters in words', () => {
    expect(filtersText(1)).toBe('1 filter');
    expect(filtersText(3)).toBe('3 filters');
  });
});

describe('removeKeepingFocus', () => {
  it('focuses the cross that takes the removed one’s place', async () => {
    const { root, crosses } = crossList(3);

    await removeKeepingFocus(
      root,
      '.token-x',
      () => crosses[1]!.remove(),
      crosses[1]!,
      () => undefined,
    );

    expect(document.activeElement).toBe(crosses[2]);
  });

  it('focuses the new last cross when the last one goes', async () => {
    const { root, crosses } = crossList(2);

    await removeKeepingFocus(
      root,
      '.token-x',
      () => crosses[1]!.remove(),
      crosses[1]!,
      () => undefined,
    );

    expect(document.activeElement).toBe(crosses[0]);
  });

  it('hands focus elsewhere when no cross is left', async () => {
    const { root, crosses } = crossList(1);
    const focusElsewhere = vi.fn();

    await removeKeepingFocus(root, '.token-x', () => crosses[0]!.remove(), crosses[0]!, focusElsewhere);

    expect(focusElsewhere).toHaveBeenCalledOnce();
  });

  it('hands focus elsewhere when the list is gone', async () => {
    const focusElsewhere = vi.fn();

    await removeKeepingFocus(
      ref(undefined),
      '.token-x',
      () => undefined,
      document.createElement('button'),
      focusElsewhere,
    );

    expect(focusElsewhere).toHaveBeenCalledOnce();
  });
});
