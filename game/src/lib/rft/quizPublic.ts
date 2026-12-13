/**
 * @module lib/rft/quizPublic
 * Le questionnaire public dans une langue : énoncés, réponses (sans un point)
 * et verdicts, traduits sous `/en`.
 *
 * Partagé par la route `/api/redflagtest/quiz` et par la page du test, qui
 * l'écrit directement dans son HTML depuis le 2026-12-13 : le navigateur n'a
 * plus à le redemander, soit une requête CDN de moins à chaque partie lancée.
 */

import { lireQuizPublic, lireVerdictsPublics } from './repository';
import { traduireQuestions, traduireVerdict } from './traduction';
import { chargerSiAnglais } from '@/lib/i18n/traductionsBase';
import type { Langue } from '@/lib/i18n/langue';

export async function chargerQuizPublic(langue: Langue) {
  await chargerSiAnglais('rft', langue);
  const [quiz, verdicts] = await Promise.all([lireQuizPublic(), lireVerdictsPublics()]);
  return {
    ...quiz,
    questions: traduireQuestions(quiz.questions, langue),
    verdicts: verdicts.map((v) => traduireVerdict(v, langue)),
  };
}

/** Ce que la page passe au questionnaire : seulement ce qu'il affiche. */
export type QuizInitial = Pick<Awaited<ReturnType<typeof chargerQuizPublic>>, 'questions' | 'verdicts'>;

/**
 * Pour les pages du test : le questionnaire, ou `null` si la base ne répond
 * pas — le navigateur le demandera alors lui-même à la route, comme avant.
 */
export async function quizPourLaPage(
  langue: Langue,
  borner: <T>(travail: Promise<T>) => Promise<T>,
): Promise<QuizInitial | null> {
  try {
    const { questions, verdicts } = await borner(chargerQuizPublic(langue));
    return questions.length > 0 ? { questions, verdicts } : null;
  } catch {
    return null;
  }
}
