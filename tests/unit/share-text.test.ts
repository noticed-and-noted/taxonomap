/** Sharing lines of text: the share sheet on touch screens, the clipboard everywhere else. */
import { shareText } from '~/lib/share/text';

const share = vi.fn<(data: ShareData) => Promise<void>>();
const writeText = vi.fn<(text: string) => Promise<void>>();

function onDevice({ isTouch, canShare }: { isTouch: boolean; canShare: boolean }) {
  vi.stubGlobal('navigator', { clipboard: { writeText }, ...(canShare && { share }) });
  vi.stubGlobal('window', { matchMedia: () => ({ matches: isTouch }) });
}

beforeEach(() => {
  share.mockReset().mockResolvedValue();
  writeText.mockReset().mockResolvedValue();
});
afterEach(() => vi.unstubAllGlobals());

describe('shareText', () => {
  it('opens the share sheet on a touch screen that has one', async () => {
    onDevice({ isTouch: true, canShare: true });
    await expect(shareText('8/10')).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({ text: '8/10' });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('leaves it there when the player closes the sheet, and copies when the sheet refuses', async () => {
    onDevice({ isTouch: true, canShare: true });
    share.mockRejectedValueOnce(new DOMException('closed', 'AbortError'));
    await expect(shareText('8/10')).resolves.toBe('shared');
    share.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
    await expect(shareText('8/10')).resolves.toBe('copied');
    share.mockRejectedValueOnce(new TypeError('no'));
    await expect(shareText('8/10')).resolves.toBe('copied');
  });

  it.each([
    { isTouch: false, canShare: true },
    { isTouch: true, canShare: false },
  ])('copies otherwise: %o', async (device) => {
    onDevice(device);
    await expect(shareText('8/10')).resolves.toBe('copied');
    writeText.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
    await expect(shareText('8/10')).resolves.toBe('failed');
  });
});
