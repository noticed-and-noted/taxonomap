/** The result people paste to their friends: no animal is named, so it gives nothing away. */
import { isDailyPack } from './pack';
import { BULLSEYE_KM, MAX_SCORE, titleFor } from './score';
import type { RoundResult } from './types';

/** The game's own address. */
export const GAME_PATH = '/what-on-earth/';

/** A pin beyond this was on the wrong part of the planet. */
const WARM_KM = 1500;

/** The name guess and the pin as two emoji. */
function marks({ isNamed, distanceKm }: RoundResult): string {
  const name = isNamed ? '👂' : '🙉';
  if (distanceKm === null) return `${name}🕳️`;
  if (distanceKm <= BULLSEYE_KM) return `${name}🎯`;
  return `${name}${distanceKm <= WARM_KM ? '📍' : '🧭'}`;
}

/** What the share mark for a round means, in words, for screen readers. */
export function describeRound({ isNamed, distanceKm }: RoundResult): string {
  const name = isNamed ? 'Named it' : 'Fooled';
  return distanceKm === null ? `${name}, no pin` : `${name}, pin ${distanceText(distanceKm)}`;
}

/** "spot on" or "about 2,300 km off". */
export function distanceText(distanceKm: number): string {
  if (distanceKm <= BULLSEYE_KM) return 'spot on';
  return `about ${(Math.round(distanceKm / 100) * 100).toLocaleString('en')} km off`;
}

/**
 * A link to the same pack, with the score to beat.
 * @param origin The site's address, such as `https://app.taxonomap.com`.
 */
export function challengeUrl(origin: string, pack: string, score: number): string {
  return `${origin}${GAME_PATH}?${new URLSearchParams({ pack, beat: String(score) })}`;
}

/** A score to beat from a link, or null when it isn't one a game can end on. */
export function parseScoreToBeat(raw: string | null): number | null {
  if (!raw || !/^\d{1,4}$/.test(raw)) return null;
  const score = Number(raw);
  return score <= MAX_SCORE ? score : null;
}

/** The text to share, without its link. */
export function shareText(pack: string, results: readonly RoundResult[], score: number): string {
  const day = isDailyPack(pack) ? ` ${pack}` : '';
  return [
    `What On Earth Was That?${day}`,
    `${score.toLocaleString('en')} / ${MAX_SCORE.toLocaleString('en')} · ${titleFor(score)}`,
    results.map(marks).join(' '),
  ].join('\n');
}
