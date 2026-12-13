import { NextRequest } from 'next/server';
import { withApiHandler, apiSuccess, apiError } from '@/lib/apiHelpers';
import { choisirDuel } from '@/lib/jeu/choisirDuel';

export const dynamic = 'force-dynamic';

/**
 * Le prochain duel. Le choix lui-même vit dans `lib/jeu/choisirDuel`, partagé
 * avec `/api/vote`, qui rapporte le duel d'après avec le vote (2026-12-13).
 * Cette route sert le premier duel d'une partie, et de repli.
 */
export const GET = withApiHandler(async (request: NextRequest) => {
  const choix = await choisirDuel(new URL(request.url).searchParams);
  if (!choix.ok) return apiError(choix.code, choix.message, choix.status);
  return apiSuccess(choix.data);
}, { rateLimit: true });
