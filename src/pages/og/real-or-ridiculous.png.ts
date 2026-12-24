import type { APIRoute } from 'astro';
import { renderNameGameCard } from '~/lib/og/name-game-card';

/** Open Graph card PNG for Real or Ridiculous. */
export const GET: APIRoute = async () =>
  new Response(new Uint8Array(await renderNameGameCard()), { headers: { 'Content-Type': 'image/png' } });
