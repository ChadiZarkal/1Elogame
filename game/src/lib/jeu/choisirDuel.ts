/**
 * @module lib/jeu/choisirDuel
 * Le choix du prochain duel de « Le pire des deux », à partir des paramètres
 * que le navigateur envoie (duels déjà vus, éléments récents, catégorie,
 * âge, langue).
 *
 * Partagé par `/api/duel` et par `/api/vote` : depuis le 2026-12-13, le vote
 * peut rapporter le duel d'après dans sa réponse (`suivant`), ce qui épargne
 * une requête par vote. Vercel facture chaque requête et a mis le compte en
 * pause pour dépassement.
 */

import { selectDuelPair, toElementDTO, type AntiRepeatContext } from '@/lib/algorithm';
import { getActiveElements, getStarredPairs } from '@/lib/repositories';
import { loadAlgorithmConfig } from '@/lib/algorithmConfig';
import { MAX_SEEN_DUELS_STRING_LENGTH } from '@/config/constants';
import { filterAdultContent, isAdultOnlyCategory, isMinorBracket } from '@/lib/contentRating';
import { langueDe } from '@/lib/i18n/langue';
import { traduireElement } from '@/lib/jeu/traduction';
import { chargerSiAnglais } from '@/lib/i18n/traductionsBase';

type ElementDuel = ReturnType<typeof toElementDTO>;

export type ChoixDuel =
  | { ok: true; data: { elementA: ElementDuel | null; elementB: ElementDuel | null; allExhausted: boolean } }
  | { ok: false; code: string; message: string; status: number };

export async function choisirDuel(searchParams: URLSearchParams): Promise<ChoixDuel> {
  const seenDuelsParam = searchParams.get('seenDuels') || '';
  const categoryParam = searchParams.get('category') || null;
  const recentElementsParam = searchParams.get('recentElements') || '';
  const appearancesParam = searchParams.get('appearances') || '';

  // Guard against oversized params
  if (seenDuelsParam.length > MAX_SEEN_DUELS_STRING_LENGTH || recentElementsParam.length > 5_000 || appearancesParam.length > 5_000) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'Paramètres trop longs', status: 400 };
  }

  const seenDuels = new Set<string>(seenDuelsParam ? seenDuelsParam.split(',').filter(Boolean) : []);

  const antiRepeatContext: AntiRepeatContext = {
    recentElementIds: recentElementsParam ? recentElementsParam.split(',').filter(Boolean) : [],
    elementAppearances: {},
  };

  if (appearancesParam) {
    for (const entry of appearancesParam.split(',').filter(Boolean)) {
      const [id, countStr] = entry.split(':');
      if (id && countStr) antiRepeatContext.elementAppearances[id] = parseInt(countStr, 10) || 0;
    }
  }

  // Le contenu « Amour & Sexe » n'est pas servi aux mineurs.
  const restrictAdultContent = isMinorBracket(searchParams.get('age'));
  if (restrictAdultContent && isAdultOnlyCategory(categoryParam)) {
    return { ok: false, code: 'FORBIDDEN_CATEGORY', message: 'Cette catégorie est réservée aux majeurs', status: 403 };
  }

  // Load persisted algorithm config (Supabase in prod, cached in memory)
  const algorithmConfig = await loadAlgorithmConfig();

  // Fetch data via repository (mock/prod abstracted away)
  const [allElements, starredPairs] = await Promise.all([
    getActiveElements(categoryParam),
    getStarredPairs(),
  ]);

  const elements = filterAdultContent(allElements, restrictAdultContent);

  if (elements.length < 2) {
    return { ok: false, code: 'INSUFFICIENT_ELEMENTS', message: 'Pas assez d\'éléments actifs pour créer un duel', status: 400 };
  }

  const pair = selectDuelPair(elements, seenDuels, antiRepeatContext, starredPairs, algorithmConfig);

  if (!pair) {
    return { ok: true, data: { elementA: null, elementB: null, allExhausted: true } };
  }

  const [elementA, elementB] = pair;
  // `?lang=en` : les deux comportements en anglais. Les identifiants, donc les
  // votes, restent ceux de la base.
  const langue = langueDe(searchParams.get('lang'));
  await chargerSiAnglais('jeu', langue);
  const dto = (e: typeof elementA) => {
    const d = toElementDTO(e);
    return { ...d, texte: traduireElement(d.texte, langue) };
  };
  return { ok: true, data: { elementA: dto(elementA), elementB: dto(elementB), allExhausted: false } };
}
