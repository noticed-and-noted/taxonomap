import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { useTaxonGallery } from '~/composables/useTaxonGallery';
import type { UsableImage } from '~/lib/gbif';
import { taxonPhotos, type PhotoTaxon } from '~/lib/photos/taxon-photos';

vi.mock('~/lib/photos/taxon-photos', () => ({ taxonPhotos: vi.fn() }));

const image = (url: string) => ({ url }) as UsableImage;

/** A closed lightbox on a species, its given photo `lead`. */
function closedGallery() {
  const isOpen = ref(false);
  const taxon: PhotoTaxon = { key: 1, rank: 'SPECIES' };
  const gallery = effectScope().run(() =>
    useTaxonGallery(
      isOpen,
      () => taxon,
      () => [image('lead')],
    ),
  )!;
  return { isOpen, ...gallery };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('useTaxonGallery', () => {
  // Braces matter: a returned mock would be run as the teardown.
  beforeEach(() => {
    vi.mocked(taxonPhotos).mockReset();
  });

  it('keeps the given photo when the lookup fails', async () => {
    vi.mocked(taxonPhotos).mockRejectedValue(new Error('offline'));
    const { isOpen, images, isLoading } = closedGallery();
    isOpen.value = true;
    await settle();

    expect(images.value.map((photo) => photo.url)).toEqual(['lead']);
    expect(isLoading.value).toBe(false);
  });

  it('cancels the lookup when the lightbox closes, ignoring its photos', async () => {
    let resolvePhotos!: (photos: UsableImage[]) => void;
    vi.mocked(taxonPhotos).mockReturnValue(new Promise((resolve) => (resolvePhotos = resolve)));
    const { isOpen, images } = closedGallery();
    isOpen.value = true;
    await nextTick();
    isOpen.value = false;
    await nextTick();
    resolvePhotos([image('late')]);
    await settle();

    expect(vi.mocked(taxonPhotos).mock.calls[0]![1]!.signal!.aborted).toBe(true);
    expect(images.value.map((photo) => photo.url)).toEqual(['lead']);
  });

  it('shows the given photo until the lightbox opens and the taxon photos arrive', async () => {
    vi.mocked(taxonPhotos).mockResolvedValue([image('lead'), image('second')]);
    const { isOpen, images, isLoading } = closedGallery();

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
