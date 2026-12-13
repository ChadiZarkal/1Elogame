/**
 * @module redflagtest/page
 * Le Red Flag Test.
 *
 * Le front-end vient de `ChadiZarkal/redorgreenorigin`, repris tel quel. Le
 * contenu — questions, réponses, points, tags, verdicts — se saisit dans
 * `/admin/redflagtest` et vit en base. Rien n'est écrit en dur ici.
 *
 * Le cadre reproduit le markup d'origine : `main.main-container` >
 * `div.client-container` > `header.site-header`. Ces noms sont ce que
 * `flac.css` stylise ; les renommer supprimerait le design en silence.
 */

import { PageTest } from './PageTest';
import { quizPourLaPage } from '@/lib/rft/quizPublic';
import { withPrerenderTimeout } from '@/lib/prerenderTimeout';

/**
 * Le questionnaire est écrit dans la page (2026-12-13) : le navigateur ne le
 * redemande plus à `/api/redflagtest/quiz`, une requête CDN de moins par
 * partie. Relu toutes les cinq minutes, comme le faisait le cache de la route :
 * une question modifiée dans l'admin met au plus ce temps à apparaître.
 */
export const revalidate = 300;

export default async function RedflagtestPage() {
  return <PageTest langue="fr" quizInitial={await quizPourLaPage('fr', withPrerenderTimeout)} />;
}
