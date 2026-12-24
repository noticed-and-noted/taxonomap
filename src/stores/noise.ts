/** What On Earth Was That?'s memory of the daily game: today's result, and how many days running it has been played. */
import { atom } from 'nanostores';
import { DAY } from '~/lib/util/time';
import type { RoundResult } from '~/lib/noise/types';

const NOISE_KEY = 'noise-daily';

export interface DailyRecord {
  /** The last day played, which is also its pack's code. */
  pack: string;
  results: RoundResult[];
  /** Days in a row played, up to that one. */
  streak: number;
}

/** The last daily game finished, on this visit or an earlier one. */
export const $lastDaily = atom<DailyRecord | null>(typeof window === 'undefined' ? null : saved());

/** Whether a stored value still has the shape the game reads. */
function isDailyRecord(value: unknown): value is DailyRecord {
  const record = value as DailyRecord | null;
  return typeof record?.pack === 'string' && typeof record.streak === 'number' && Array.isArray(record.results);
}

function saved(): DailyRecord | null {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(NOISE_KEY) ?? 'null');
    return isDailyRecord(stored) ? stored : null;
  } catch {
    /* Storage blocked or corrupt: start afresh. */
    return null;
  }
}

/** Remembers a finished daily game, adding to the streak when the last one was the day before. */
export function rememberDaily(pack: string, results: RoundResult[]): void {
  const last = $lastDaily.get();
  if (last?.pack === pack) return;
  const isNextDay = last !== null && Date.parse(pack) - Date.parse(last.pack) === DAY;
  const record = { pack, results, streak: isNextDay ? last.streak + 1 : 1 };
  $lastDaily.set(record);
  try {
    localStorage.setItem(NOISE_KEY, JSON.stringify(record));
  } catch {
    /* Storage unavailable (private mode, blocked): the streak lasts for this visit. */
  }
}
