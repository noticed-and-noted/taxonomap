/** Closer Cousin's answers: every question against the tree, and the tree against the species. */
import { closerOf, lineageOf, sharedClade } from '~/lib/closer-cousin/kinship';
import { QUESTIONS } from '~/lib/closer-cousin/questions';
import { labelOf, phraseOf, SPECIES, type SpeciesId } from '~/lib/closer-cousin/species';
import { TREE, type Clade } from '~/lib/closer-cousin/tree';

const speciesIds = Object.keys(SPECIES) as SpeciesId[];

/** Every species on the tree, once for each place it hangs. */
function leavesOf(clade: Clade): SpeciesId[] {
  return clade.members.flatMap((member) => (typeof member === 'string' ? [member] : leavesOf(member)));
}

/** Every clade on the tree. */
function cladesOf(clade: Clade): Clade[] {
  return [clade, ...clade.members.flatMap((member) => (typeof member === 'string' ? [] : cladesOf(member)))];
}

describe('the tree', () => {
  it('holds every species exactly once', () => {
    expect(leavesOf(TREE).toSorted()).toEqual(speciesIds.toSorted());
  });

  it('has no clade of one, and no two clades of the same name', () => {
    const clades = cladesOf(TREE);
    expect(clades.filter((clade) => clade.members.length < 2)).toEqual([]);
    expect(new Set(clades.map((clade) => clade.scientificName)).size).toBe(clades.length);
  });
});

describe('the questions', () => {
  it.each(QUESTIONS.map((question) => [question.subject, question.closer, question.farther] as const))(
    '%s is closer to %s than to %s',
    (subject, closer, farther) => {
      expect(closerOf(subject, closer, farther)).toBe(closer);
      expect(closerOf(subject, farther, closer)).toBe(closer);
    },
  );

  it('never ask the same thing twice, and use every species', () => {
    const asked = QUESTIONS.map(({ subject, closer, farther }) => `${subject}: ${[closer, farther].toSorted()}`);
    expect(new Set(asked).size).toBe(QUESTIONS.length);
    const used = new Set(QUESTIONS.flatMap(({ subject, closer, farther }) => [subject, closer, farther]));
    expect(speciesIds.filter((id) => !used.has(id))).toEqual([]);
  });
});

describe('kinship', () => {
  it('finds the smallest clade two species share', () => {
    expect(sharedClade('you', 'chimpanzee').scientificName).toBe('Hominini');
    expect(sharedClade('flyAgaric', 'you').scientificName).toBe('Opisthokonta');
    expect(sharedClade('oak', 'you')).toBe(TREE);
  });

  it('calls a tie where the tree leaves the order open', () => {
    expect(closerOf('kelp', 'you', 'oak')).toBeNull();
    expect(closerOf('flyingFox', 'blueWhale', 'lion')).toBeNull();
  });

  it('knows nothing of a species that is not on the tree', () => {
    expect(lineageOf('unicorn' as SpeciesId)).toEqual([]);
    expect(sharedClade('unicorn' as SpeciesId, 'you')).toBe(TREE);
  });
});

describe('names', () => {
  it('read well alone and mid-sentence', () => {
    expect(labelOf('flyAgaric')).toBe('Fly agaric');
    expect(phraseOf('flyAgaric')).toBe('the fly agaric');
    expect(phraseOf('you')).toBe('you');
    expect(phraseOf('tyrannosaurus')).toBe('T. rex');
  });
});

it('the best streak is 0 on the server, which has no storage', async () => {
  const { $bestStreak } = await import('~/stores/closer-cousin');
  expect($bestStreak.get()).toBe(0);
});
