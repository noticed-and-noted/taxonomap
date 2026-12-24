/**
 * Sharing a finished Closer Cousin run: a challenge link with its message, and the picture that goes with it. The
 * picture is made as the run ends, not on the click: Safari opens the share sheet only straight after a tap.
 */
import { onScopeDispose, ref } from 'vue';
import { CARD_SIZE, drawCousinCard, loadRoundPhotos } from '~/lib/closer-cousin/card';
import { challengeUrl, type CousinRound } from '~/lib/closer-cousin/run';
import { challengeMessage } from '~/lib/closer-cousin/words';
import { loadShareFonts, readShareTheme } from '~/lib/share/compose';
import { currentTheme } from '~/lib/theme';

/** A run that has ended. */
export interface EndedRun {
  seed: number;
  streak: number;
  /** The question that ended it, or the last one of a run with none wrong. */
  round: CousinRound;
  isLost: boolean;
}

/** How sharing went: the share sheet says so itself, so only a copy, or a failure, needs words. */
export type ShareOutcome = 'none' | 'copied' | 'failed';

const CARD_FILE_NAME = 'closer-cousin.png';

async function makeCard({ round, streak }: EndedRun): Promise<File | null> {
  const theme = readShareTheme(currentTheme());
  const [photos] = await Promise.all([loadRoundPhotos(round), loadShareFonts(theme)]);
  const canvas = document.createElement('canvas');
  Object.assign(canvas, CARD_SIZE);
  const context = canvas.getContext('2d');
  if (!context) return null;
  drawCousinCard({ context, theme }, { round, streak, photos }, window.location.host);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob && new File([blob], CARD_FILE_NAME, { type: blob.type });
}

const isDismissal = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

/** The run's picture once it is made, and the function that sends the challenge. */
export function useCousinCard(run: EndedRun) {
  const card = ref<File | null>(null);
  const cardUrl = ref<string | null>(null);
  const outcome = ref<ShareOutcome>('none');
  let isGone = false;

  // Without a picture (a browser that can't draw one) the challenge still goes out as words and a link.
  void makeCard(run)
    .catch(() => null)
    .then((made) => {
      if (!made || isGone) return;
      card.value = made;
      cardUrl.value = URL.createObjectURL(made);
    });

  onScopeDispose(() => {
    isGone = true;
    if (cardUrl.value) URL.revokeObjectURL(cardUrl.value);
  });

  const text = challengeMessage(run.streak, run.isLost ? run.round : null);
  const url = challengeUrl(window.location.origin, { seed: run.seed, streakToBeat: run.streak });

  async function copyChallenge() {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    outcome.value = 'copied';
  }

  /** Opens the device's share sheet, or copies the message where there is none. */
  async function sendChallenge() {
    outcome.value = 'none';
    const withCard = { text, url, ...(card.value && { files: [card.value] }) };
    try {
      if (!navigator.share) await copyChallenge();
      else await navigator.share(navigator.canShare?.(withCard) ? withCard : { text, url });
    } catch (error) {
      if (!isDismissal(error)) outcome.value = 'failed';
    }
  }

  return { cardUrl, fileName: CARD_FILE_NAME, url, outcome, sendChallenge };
}
