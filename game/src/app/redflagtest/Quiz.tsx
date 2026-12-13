'use client';

/**
 * @module redflagtest/Quiz
 * La boucle de jeu, sur le markup de référence.
 *
 *   div.game-wrapper > div.bracket-message
 *                    > div.progress-bar > div.score-cursor
 *                                       > div.rounded-wrapper > div.progress-bar-cell
 *                    > div.progress-bar-captions
 *                    > div.finish-block
 *                    > div.question-container > div.question-block
 *
 * Ces noms de classes ne sont pas décoratifs : ce sont exactement ceux que
 * `flac.css` stylise. Les renommer laisserait tomber le design sans un
 * avertissement.
 *
 * La phase est portée par <body> — `switch-quiz-ongoing`, `switch-quiz-end`,
 * `switch-loading` — comme dans l'original. Plusieurs règles en dépendent :
 * l'apparition du mesureur, les légendes de la barre, le repli du logo, la
 * pulsation du fond pendant le calcul. Poser ces classes n'est pas cosmétique,
 * c'est ce qui allume le design.
 *
 * CE QUE CE COMPOSANT NE SAIT PAS, ET NE DOIT PAS SAVOIR
 *   Les points. Le serveur envoie un `indice` de 0 à 2 par réponse, qui suffit
 *   à faire bouger l'aiguille dans le bon sens et ne permet pas de reconstituer
 *   le barème. Le score est calculé à la soumission, à partir des seuls
 *   identifiants de réponses.
 */

import { useCallback, useEffect, useState } from 'react';
import Link from '@/components/ui/LienIntention';
import { getSession, initSession } from '@/lib/session';
import { avancerAiguille } from '@/lib/rft/score';
import type { PlayerProfile } from '@/types/game';
import type { Indice, QuestionPublique, Resultat, Verdict } from '@/lib/rft/types';
import { ProfilStep } from './ProfilStep';
import { Pari } from './Pari';
import { Interstitiel } from './Interstitiel';
import { Recap } from './Recap';
import { BanniereRegie } from '@/components/ads/BanniereRegie';
import { RFT_BANNIERE, banniereActive } from '@/config/ads';
import { modeTestActif, useGesteModeTest } from './modeTest';
import { useTextesRft } from './textes';
import { useLangue } from '@/lib/i18n/LangueContexte';
import {
  enregistrer,
  oublier,
  reprendre,
  reprendreA,
  type Choix,
  type PartieEnCours,
} from './partieEnCours';

type Phase = 'chargement' | 'profil' | 'pari' | 'reprise' | 'jeu' | 'pub' | 'recap' | 'erreur';

/** La classe que `flac.css` attend sur <body> pour chaque phase. */
const CLASSE_BODY: Partial<Record<Phase, string>> = {
  jeu: 'switch-quiz-ongoing',
  recap: 'switch-quiz-end',
  chargement: 'switch-loading',
};

const TOUTES_LES_CLASSES = ['switch-quiz-ongoing', 'switch-loading', 'switch-quiz-end'];

interface QuizCharge {
  questions: QuestionPublique[];
  verdicts: Verdict[];
}

/**
 * Rejoue les réponses reprises pour retrouver la position de l'aiguille.
 *
 * Elle n'est pas sauvegardée : elle se déduit des réponses, et un état dupliqué
 * est un état qui finit par se contredire.
 */
function aiguillePour(questions: QuestionPublique[], choix: Choix[]): number {
  const indices = new Map<string, Indice>();
  for (const q of questions) {
    for (const r of q.reponses) indices.set(r.id, r.indice);
  }
  return choix.reduce(
    (position, c) => avancerAiguille(position, indices.get(c.answerId) ?? 1, questions.length),
    50,
  );
}

/**
 * `presentation` : le texte rendu côté serveur par `page.tsx` (voir
 * `Presentation`). Affiché tant que la partie n'a pas commencé — c'est lui que
 * Google lit —, retiré dès la première question.
 *
 * `quizInitial` : le questionnaire, écrit dans la page par le serveur depuis
 * le 2026-12-13. Une requête CDN de moins par partie ; sans lui (base
 * injoignable au rendu), il est demandé à `/api/redflagtest/quiz` comme avant.
 */
export function Quiz({
  presentation,
  quizInitial = null,
}: {
  presentation?: React.ReactNode;
  /** Le questionnaire écrit dans la page par le serveur ; `null` : à demander. */
  quizInitial?: QuizCharge | null;
} = {}) {
  const [phase, setPhase] = useState<Phase>('chargement');
  const [quiz, setQuiz] = useState<QuizCharge | null>(null);
  const [profil, setProfil] = useState<PlayerProfile | null>(null);
  const [index, setIndex] = useState(0);
  const [choix, setChoix] = useState<Choix[]>([]);
  const [clique, setClique] = useState<string | null>(null);
  const [aiguille, setAiguille] = useState(50);
  const [resultat, setResultat] = useState<Resultat | null>(null);
  const [message, setMessage] = useState('');
  const [debut, setDebut] = useState<number | null>(null);
  /** La partie interrompue proposée à la reprise, le temps que le joueur tranche. */
  const [enAttente, setEnAttente] = useState<PartieEnCours | null>(null);
  /** Le score parié avant la partie ; `null` quand le joueur a passé. */
  const [pari, setPari] = useState<number | null>(null);
  /** Cinq taps sur « Question X sur Y » : le mode test (voir `modeTest`). */
  const gesteModeTest = useGesteModeTest();
  const langue = useLangue();
  const t = useTextesRft();

  // Pousser un état dans le DOM est la seule chose pour laquelle un effet est
  // réellement fait.
  useEffect(() => {
    document.body.classList.remove(...TOUTES_LES_CLASSES);
    const voulue = CLASSE_BODY[phase];
    if (voulue) document.body.classList.add(voulue);
    return () => document.body.classList.remove(...TOUTES_LES_CLASSES);
  }, [phase]);

  /** Entrer en partie, ou proposer de reprendre celle qui traîne. */
  const entrer = useCallback((questions: QuestionPublique[]) => {
    const interrompue = reprendre(questions);
    if (interrompue) {
      setEnAttente(interrompue);
      setPhase('reprise');
      return;
    }
    setPhase('pari');
  }, []);

  /** Le pari est pris (ou passé) : la partie commence. */
  const parier = (valeur: number | null) => {
    setPari(valeur);
    setDebut(Date.now());
    setPhase('jeu');
  };

  useEffect(() => {
    let vivant = true;

    const installer = (charge: QuizCharge) => {
      setQuiz({ questions: charge.questions, verdicts: charge.verdicts });

      // Le profil du site, donné une fois pour tous les jeux.
      const connu = getSession()?.profile ?? null;
      if (connu) {
        setProfil(connu);
        entrer(charge.questions);
      } else {
        setPhase('profil');
      }
    };

    (async () => {
      // Écrit dans la page : rien à demander. La promesse résolue garde le même
      // déroulé que la réponse du réseau (l'état change après le montage).
      if (quizInitial && quizInitial.questions.length > 0) {
        await Promise.resolve();
        if (vivant) installer(quizInitial);
        return;
      }

      try {
        // La langue dans l'adresse : le CDN garde une copie par langue.
        const reponse = await fetch(`/api/redflagtest/quiz?lang=${langue}`);
        const json = await reponse.json();
        if (!vivant) return;

        if (!json.success) {
          setMessage(json.error?.message ?? t.erreurChargement);
          setPhase('erreur');
          return;
        }
        if (json.data.questions.length === 0) {
          setMessage(t.erreurVide);
          setPhase('erreur');
          return;
        }

        installer({ questions: json.data.questions, verdicts: json.data.verdicts });
      } catch {
        if (!vivant) return;
        setMessage(t.erreurConnexion);
        setPhase('erreur');
      }
    })();

    return () => { vivant = false; };
  }, [entrer, langue, t, quizInitial]);

  const demarrer = (choisi: PlayerProfile) => {
    setProfil(choisi);
    // Enregistré comme session de site : les autres jeux le retrouveront.
    initSession(choisi);
    if (quiz) entrer(quiz.questions);
  };

  const reprendrePartie = () => {
    if (!quiz || !enAttente) return;
    setChoix(enAttente.choix);
    setIndex(reprendreA(quiz.questions, enAttente.choix));
    setAiguille(aiguillePour(quiz.questions, enAttente.choix));
    setDebut(enAttente.debut);
    // Le pari a été pris au début de cette partie : on ne le redemande pas.
    setPari(enAttente.pari ?? null);
    setEnAttente(null);
    setPhase('jeu');
  };

  const repartirDeZero = () => {
    oublier();
    setEnAttente(null);
    setChoix([]);
    setIndex(0);
    setAiguille(50);
    setPhase('pari');
  };

  const envoyer = useCallback(
    async (finaux: Choix[], qui: PlayerProfile | null, depuis: number | null) => {
      // La pause publicitaire s'ouvre tout de suite, et le résultat se calcule
      // derrière elle (voir `Interstitiel`).
      setPhase('pub');
      // La partie est allée au bout : la sauvegarde n'a plus lieu d'être, et la
      // garder ferait proposer une reprise à quelqu'un qui a déjà son résultat.
      oublier();
      try {
        const reponse = await fetch('/api/redflagtest/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            choix: finaux,
            sexe: qui?.sex ?? null,
            age: qui?.age ?? null,
            dureeMs: depuis ? Date.now() - depuis : null,
            // Relu à l'envoi et non au début : le mode a pu changer en route.
            test: modeTestActif(),
            pari,
            langue,
          }),
        });
        const json = await reponse.json();
        if (!json.success) {
          setMessage(json.error?.message ?? t.erreurCalcul);
          setPhase('erreur');
          return;
        }
        // Pas de passage au récap ici : c'est le joueur qui le déclenche, depuis
        // la pause, une fois le compte à rebours écoulé.
        setResultat(json.data);
      } catch {
        setMessage(t.erreurConnexionCalcul);
        setPhase('erreur');
      }
    },
    [pari, langue, t],
  );

  const repondre = useCallback(
    (question: QuestionPublique, reponse: QuestionPublique['reponses'][number]) => {
      if (!quiz || clique) return; // Le temps de l'animation, un deuxième clic ne compte pas.
      setClique(reponse.id);

      const suivants = [
        ...choix.filter((c) => c.questionId !== question.id),
        { questionId: question.id, answerId: reponse.id },
      ];
      setChoix(suivants);
      setAiguille((p) => avancerAiguille(p, reponse.indice, quiz.questions.length));

      const depuis = debut ?? Date.now();
      if (debut === null) setDebut(depuis);
      // Sauvegardé à chaque réponse : c'est la seule façon de ne rien perdre
      // d'une interruption qui, par définition, ne prévient pas.
      enregistrer({ choix: suivants, debut: depuis, maj: Date.now(), pari });

      setTimeout(() => {
        setClique(null);
        if (suivants.length >= quiz.questions.length) void envoyer(suivants, profil, depuis);
        else setIndex(reprendreA(quiz.questions, suivants));
      }, 220);
    },
    [quiz, clique, choix, debut, profil, envoyer, pari],
  );

  /**
   * Revenir sur la question précédente.
   *
   * La réponse qu'on y avait donnée est EFFACÉE : la laisser en place ferait
   * réapparaître l'écran avec un bouton déjà choisi, et surtout elle
   * continuerait de compter si le joueur refermait l'onglet sans y retoucher.
   * L'aiguille est rejouée depuis les réponses restantes plutôt que reculée
   * d'un pas — le pas dépend de la réponse, et l'inverser à l'aveugle
   * dériverait à chaque aller-retour.
   */
  const retour = useCallback(() => {
    if (!quiz || clique || index === 0) return;

    const precedente = quiz.questions[index - 1];
    const restants = choix.filter((c) => c.questionId !== precedente.id);

    setChoix(restants);
    setIndex(index - 1);
    setAiguille(aiguillePour(quiz.questions, restants));

    if (restants.length === 0) oublier();
    else enregistrer({ choix: restants, debut: debut ?? Date.now(), maj: Date.now(), pari });
  }, [quiz, clique, index, choix, debut, pari]);

  const recommencer = () => {
    oublier();
    setChoix([]);
    setIndex(0);
    setClique(null);
    setAiguille(50);
    setResultat(null);
    setPari(null);
    setPhase('pari');
  };

  if (phase === 'chargement') {
    return (
      <>
        <p className="loading-message">{t.chargement}</p>
        {presentation}
      </>
    );
  }

  if (phase === 'erreur') {
    return (
      <div className="error-message">
        <p>{message}</p>
        <Link href="/">{t.retourAccueil}</Link>
      </div>
    );
  }

  if (phase === 'profil') {
    return (
      <>
        <ProfilStep onDemarrer={demarrer} />
        {presentation}
      </>
    );
  }

  if (phase === 'pub') {
    return <Interstitiel pret={resultat !== null} onContinuer={() => setPhase('recap')} />;
  }

  if (phase === 'pari' && quiz) {
    return (
      <>
        <Pari onParier={parier} onPasser={() => parier(null)} />
        {presentation}
      </>
    );
  }

  if (phase === 'reprise' && quiz && enAttente) {
    return (
      <Reprise
        repondues={enAttente.choix.length}
        total={quiz.questions.length}
        onReprendre={reprendrePartie}
        onRecommencer={repartirDeZero}
      />
    );
  }

  const question = quiz?.questions[index];

  return (
    <>
      <div className="game-wrapper">
        {/* LE VERDICT N'EST PLUS ICI.
            `bracket-message` le posait en titre de trois centimetres au-dessus
            de la barre, et la carte le reprenait quelques pixels plus bas : le
            meme texte, deux fois, pour 230 px de hauteur. Il ne vit plus que
            dans la carte, ou il tient sur une ligne a cote du reste. */}

        {phase === 'jeu' && quiz && (
          <p className="progress-count" onClick={gesteModeTest}>
            {t.questionAvant}<strong>{index + 1}</strong>{t.questionSur}{quiz.questions.length}
          </p>
        )}

        {/* La barre ne sert plus qu'a compter les questions : au recap, c'est
            la jauge de la carte qui situe le score, et elle le fait aussi sur la
            page d'un resultat partage — ce que celle-ci ne pouvait pas. */}
        {phase !== 'recap' && (
          <ProgressBar total={quiz?.questions.length ?? 0} repondues={choix.length} />
        )}

        {/* `flac.css` cache ce bloc hors de la phase de fin, et c'est lui qui
            porte la mise en forme de tout le récap : sortir le contenu d'ici,
            c'est perdre les drapeaux, les highlights et la pastille du score. */}
        <div className="finish-block">
          {phase === 'recap' && resultat && (
            <Recap resultat={resultat} onRecommencer={recommencer} pari={pari} />
          )}
        </div>

        <div className="question-container">
          {phase === 'jeu' && question && (
            <div className="question-block" data-question={index}>
              <div className="prompt">
                <p>{question.texte}</p>
                {question.precision && <p className="prompt-helper">{question.precision}</p>}
              </div>
              <div className="button-container">
                {question.reponses.map((reponse) => (
                  <button
                    key={reponse.id}
                    type="button"
                    className={`button-answer${clique === reponse.id ? ' is-picked' : ''}`}
                    onClick={() => repondre(question, reponse)}
                  >
                    {reponse.texte}
                  </button>
                ))}
              </div>

              {/* Deux mots : le bouton est sous les réponses, et personne n'a
                  besoin qu'on lui explique où mène une flèche gauche. Le libellé
                  complet reste pour les lecteurs d'écran, qui, eux, entendent le
                  bouton hors de son contexte visuel. */}
              {index > 0 && (
                <button
                  type="button"
                  className="button-back"
                  onClick={retour}
                  aria-label={t.retourAria}
                >
                  {t.retour}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* La bannière, à la place du compteur, pendant les questions seulement.
          Tant que l'emplacement n'a pas de clé, le compteur reste. */}
      {banniereActive(RFT_BANNIERE) ? (
        phase === 'jeu' && (
          <aside className="rft-banniere" aria-label={t.publicite}>
            <p className="rft-banniere__label" aria-hidden>{t.publicite}</p>
            <BanniereRegie unit={RFT_BANNIERE} />
          </aside>
        )
      ) : (
        <Meter position={aiguille} />
      )}
    </>
  );
}

/**
 * L'écran de reprise.
 *
 * Il n'apparaît qu'au-delà de trois réponses enregistrées : en deçà, il coûte
 * un écran de plus pour économiser quatre secondes, et le joueur perd au
 * change. « Recommencer » est proposé au même endroit, parce qu'une reprise
 * imposée à quelqu'un qui voulait repartir de zéro est une impasse.
 */
function Reprise({
  repondues, total, onReprendre, onRecommencer,
}: {
  repondues: number;
  total: number;
  onReprendre: () => void;
  onRecommencer: () => void;
}) {
  const t = useTextesRft();
  return (
    <section className="intro-wrapper">
      <h2>{t.repriseTitre}</h2>
      <div className="intro-form">
        <p className="intro-note">
          {t.repriseAvant}<strong>{repondues} / {total}</strong>{t.repriseApres}
        </p>
        <button type="button" className="button-start" onClick={onReprendre}>
          {t.reprendre}
        </button>
        <button type="button" className="button-back" onClick={onRecommencer}>
          {t.recommencerDebut}
        </button>
      </div>
    </section>
  );
}

/**
 * La barre de progression : une cellule par question, qui se remplit.
 *
 * Elle ne porte plus de curseur. Il y avait été branché sur l'aiguille pendant
 * toute la partie, où il faisait doublon avec le mesureur du bas — et surtout,
 * posé sur une barre qui compte les questions, il se lisait comme un « tu es
 * ici » alors qu'il annonçait un score provisoire.
 *
 * Au récap, la barre disparaît : c'est la jauge de la carte qui situe le score,
 * au même endroit que sur la page d'un résultat partagé.
 */
function ProgressBar({
  total, repondues,
}: { total: number; repondues: number }) {
  return (
    <div className="progress-bar">
      <div className="rounded-wrapper">
        {total <= CELLULES_MAX ? (
          Array.from({ length: total }, (_, i) => (
            <div
              key={i}
              className={`progress-bar-cell cell-${i + 1}${i < repondues ? ' cell-active' : ''}`}
            />
          ))
        ) : (
          <div
            className="progress-bar-fill"
            style={{ width: `${total > 0 ? (repondues / total) * 100 : 0}%` }}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Au-delà, les cellules cessent d'être lisibles.
 *
 * Chacune porte 4 px de marge. Sur un téléphone de 375 px, la barre en fait
 * 343 : à trente-sept questions il reste 343 − 36 × 4 = 199 px pour trente-sept
 * cellules, soit 5,4 px chacune. Ce n'est plus une barre de progression, c'est
 * une rayure. Une barre pleine dit la même chose et se lit.
 */
const CELLULES_MAX = 15;

/**
 * Le « redflag-o-meter », ancré en bas de l'écran.
 *
 * Il n'affiche jamais de nombre : tout l'effet du récap tient à ce que les
 * questions soient passées sans en montrer un seul. `flac.css` ne le rend
 * visible que sous `body.switch-quiz-ongoing`, donc sa disparition au moment du
 * calcul n'est pas pilotée ici.
 */
function Meter({ position }: { position: number }) {
  return (
    <div className="redflag-o-meter" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- markup de
          référence : `flac.css` dimensionne ces images par leur classe, et
          next/image réécrirait le src, ce qui ferait cesser de correspondre la
          feuille conforme. */}
      <img className="meter-bg" src="/rft/img/redflag-o-meter-bg.svg" alt="" />
      {/* eslint-disable-next-line @next/next/no-img-element -- idem. */}
      <img
        className="meter-cursor"
        src="/rft/img/cursor-triangle.svg"
        alt=""
        style={{ left: `${position}%` }}
      />
    </div>
  );
}
