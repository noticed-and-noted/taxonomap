import { canvasPhotoUrl, thumbnailUrl } from '~/lib/gbif/images';
import { md5 } from '~/lib/gbif/md5';

describe('md5', () => {
  it.each([
    ['', 'd41d8cd98f00b204e9800998ecf8427e'],
    ['abc', '900150983cd24fb0d6963f7d28e17f72'],
    ['The quick brown fox jumps over the lazy dog', '9e107d9d372bb6826bd81d3542a419d6'],
    ['ü€', '692010ce814aec196e81dfdd38d997ba'],
  ])('md5(%j)', (input, hex) => {
    expect(md5(input)).toBe(hex);
  });

  it('matches the GBIF image cache address verified against the live API', () => {
    expect(
      thumbnailUrl({
        occurrenceKey: 5937962161,
        datasetKey: 'd',
        licence: 'CC-BY',
        url: 'https://live.staticflickr.com/65535/55022647247_e96641313b_b.jpg',
      }),
    ).toMatch(/\/v1\/image\/cache\/400x\/occurrence\/5937962161\/media\/b24c9f13340fdc3795334/);
  });
});

describe('canvasPhotoUrl', () => {
  it("serves GBIF's cached photos from our own domain, and leaves other hosts' alone", () => {
    const cached = thumbnailUrl({ occurrenceKey: 7, datasetKey: 'd', licence: 'CC-BY', url: 'https://x.test/p.jpg' });
    expect(canvasPhotoUrl(cached)).toMatch(/^\/gbif-image\/400x\/occurrence\/7\/media\/[0-9a-f]{32}$/);
    const inat = 'https://inaturalist-open-data.s3.amazonaws.com/photos/1/large.jpg';
    expect(canvasPhotoUrl(inat)).toBe(inat);
  });
});
