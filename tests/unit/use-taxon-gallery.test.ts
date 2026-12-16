import { describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { useTaxonGallery } from '~/composables/useTaxonGallery';
import type { UsableImage } from '~/lib/gbif';
import { taxonPhotos } from '~/lib/photos/taxon-photos';

vi.mock('~/lib/photos/taxon-photos', () => ({ taxonPhotos: vi.fn() }));

const image = (url: string) => ({ url }) as UsableImage;

describe('useTaxonGallery', () => {
  it('shows the given photo until the lightbox opens and the taxon photos arrive', async () => {
    vi.mocked(taxonPhotos).mockResolvedValue([image('lead'), image('second')]);
    const isOpen = ref(false);
    const { images, isLoading } = effectScope().run(() =>
      useTaxonGallery(
        isOpen,
        () => ({ key: 1, rank: 'SPECIES' }),
        () => [image('lead')],
      ),
    )!;

    expect(images.value).toHaveLength(1);
    expect(taxonPhotos).not.toHaveBeenCalled();

    isOpen.value = true;
    await nextTick();
    expect(isLoading.value).toBe(true);
    await new Promise((resolve) => setTimeout(resolve));

    expect(images.value.map((photo) => photo.url)).toEqual(['lead', 'second']);
    expect(isLoading.value).toBe(false);
  });
});
