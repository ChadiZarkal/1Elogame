import { NextRequest } from 'next/server';
import { z } from 'zod';
import { withApiHandler, validateBody, apiSuccess } from '@/lib/apiHelpers';
import { recordDixMaisNote } from '@/lib/repositories/dixmais';
import { NOTE_MAX, NOTE_MIN } from '@/lib/dixmaisNote';
import { PROPOSITIONS_PAR_PROFIL } from '@/app/dixmais/moyenne';

export const dynamic = 'force-dynamic';

/**
 * Les notes de la mécanique actuelle : une info, notée seule, de 0 à 15.
 *
 * Distincte de `/api/dixmais/vote`, qui enregistre les votes de l'ancienne
 * mécanique (une note cumulée bornée à 10) dans une autre table : les deux
 * mesures ne se mélangent pas. Voir la migration 030.
 *
 * PAR PROFIL, EN UNE REQUÊTE (2026-12-13)
 *   Le jeu envoyait une requête par note, sept par profil. Vercel facture
 *   chaque requête et a mis le compte en pause pour dépassement : le jeu
 *   envoie maintenant les notes d'un profil ensemble (`notes`), à la fin du
 *   profil ou quand le joueur quitte la page. La forme à une note reste
 *   acceptée, pour les onglets ouverts sur une version antérieure. En base,
 *   rien ne change : chaque note reste une ligne, enregistrée par la même
 *   fonction.
 */
const profil = {
  session_id: z.string().min(1).max(64),
  // Facultatifs : un joueur sans profil compte dans la moyenne générale,
  // simplement pas dans une cohorte.
  sex: z.enum(['homme', 'femme', 'autre']).nullable().optional(),
  age: z.enum(['16-18', '19-22', '23-26', '27+']).nullable().optional(),
};

const uneNote = {
  // Un UUID en production ; le mode simulé sert des identifiants `mock-3`.
  statement_id: z.string().min(1).max(64),
  note: z.number().int().min(NOTE_MIN).max(NOTE_MAX),
};

const noteSchema = z.object({ ...profil, ...uneNote });

const lotSchema = z.object({
  ...profil,
  // Un profil compte sept infos ; un peu de marge pour une version future.
  notes: z.array(z.object(uneNote)).min(1).max(PROPOSITIONS_PAR_PROFIL * 2),
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const body = await req.json();

  if (body && typeof body === 'object' && 'notes' in body) {
    const { data, error } = validateBody(body, lotSchema);
    if (error) return error;
    const { notes, ...joueur } = data;
    // L'une après l'autre : l'ordre d'insertion reste celui du jeu.
    let enregistrees = 0;
    for (const n of notes) {
      if (await recordDixMaisNote({ ...joueur, ...n })) enregistrees += 1;
    }
    return apiSuccess({ recorded: enregistrees === notes.length, count: enregistrees });
  }

  const { data, error } = validateBody(body, noteSchema);
  if (error) return error;

  const recorded = await recordDixMaisNote(data);
  return apiSuccess({ recorded });
}, { rateLimit: 'public' });
