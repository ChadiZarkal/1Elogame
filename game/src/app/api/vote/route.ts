import { NextRequest } from 'next/server';
import { voteSchema } from '@/lib/validations';
import { withApiHandler, validateBody, apiSuccess, apiError } from '@/lib/apiHelpers';
import { processVote } from '@/lib/repositories';
import { choisirDuel } from '@/lib/jeu/choisirDuel';

export const dynamic = 'force-dynamic';

/**
 * Un vote de « Le pire des deux ».
 *
 * LE DUEL D'APRÈS DANS LA MÊME RÉPONSE (2026-12-13)
 *   Chaque vote coûtait deux requêtes : le vote, puis `/api/duel` pour
 *   précharger la suite. Vercel facture chaque requête et a mis le compte en
 *   pause pour dépassement. Le navigateur peut maintenant joindre au vote les
 *   paramètres du duel d'après (`suivant`, la même chaîne que la requête de
 *   `/api/duel`) : la réponse le rapporte dans `suivant`. Un échec de ce
 *   choix ne fait jamais échouer le vote — `suivant` vaut alors `null`, et le
 *   navigateur demande le duel lui-même, comme avant.
 */
export const POST = withApiHandler(async (request: NextRequest) => {
  const body = await request.json();
  const { data, error } = validateBody(body, voteSchema);
  if (error) return error;

  const { winnerId, loserId, sexe, age } = data;
  const parametresSuivant =
    typeof body?.suivant === 'string' && body.suivant.length <= 12_000 ? body.suivant : null;

  try {
    const result = await processVote(winnerId, loserId, sexe, age);
    if (parametresSuivant === null) return apiSuccess(result);

    let suivant = null;
    try {
      const choix = await choisirDuel(new URLSearchParams(parametresSuivant));
      if (choix.ok) suivant = choix.data;
    } catch {
      /* Le vote est enregistré ; le navigateur demandera le duel lui-même. */
    }
    return apiSuccess({ ...result, suivant });
  } catch (e) {
    if ((e as Error).message === 'NOT_FOUND') {
      return apiError('NOT_FOUND', 'Éléments non trouvés', 404);
    }
    throw e;
  }
}, { rateLimit: true });
