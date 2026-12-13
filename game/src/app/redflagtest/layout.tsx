import type { Metadata } from 'next';
import { FeuillesRft } from './FeuillesRft';
import { alternances } from '@/lib/i18n/alternances';

/**
 * Le front-end de référence, chargé tel quel.
 *
 * `flac.css` et `reset.css` sont les feuilles d'origine de
 * ChadiZarkal/redorgreenorigin, recopiées sans un octet de différence dans
 * `public/rft/css/`. Leurs `url("../fnt/…")` et `url("../img/…")` se résolvent
 * parce que l'arborescence `flac-resources` a gardé sa forme — le fichier n'a
 * donc besoin d'aucune retouche, et remplacer la feuille par une version plus
 * récente est une simple écrasure, jamais une fusion.
 *
 * Depuis le 2026-12-13, le navigateur ne les reçoit plus séparément : elles
 * sont mises bout à bout au build dans `public/rft/feuilles.css`, avec leurs
 * petites images incluses (`src/lib/rft/feuillesRft.ts`). Les originaux, eux,
 * ne bougent pas.
 *
 * Chargées en `<link>` plutôt qu'importées : un import ferait réécrire les URL
 * d'assets par Next, et la copie cesserait d'être conforme. Comme les balises
 * vivent dans ce layout, la feuille ne s'applique qu'aux routes
 * `/redflagtest` — ses règles `:root` et `html body` n'atteignent jamais le
 * reste du site.
 *
 * LEUR ADRESSE PORTE LA VERSION DU DÉPLOIEMENT
 *   Contrairement aux fichiers de Next, ces feuilles n'ont pas d'empreinte dans
 *   leur nom, et le service worker sert ce genre de fichier depuis son cache
 *   avant de le rafraîchir (`public/sw.js`). Après la mise en ligne des
 *   stories, un navigateur qui avait déjà visité le test recevait le nouveau
 *   HTML avec l'ANCIENNE `adapter.css` : les stories s'affichaient sans mise en
 *   forme, sous la page, et leur grand logo passait pour une seconde barre du
 *   site. L'adresse porte désormais l'empreinte de leur contenu : elle change
 *   dès qu'une feuille change, et un cache périmé ne peut plus la servir.
 */

export const metadata: Metadata = {
  // « red flag test » est la requête visée : en tête, tel qu'on le tape.
  title: 'Red Flag Test gratuit : es-tu un red flag ?',
  description:
    'Fais le Red Flag Test, gratuit et anonyme : découvre ton score de red flag en pourcentage, ton profil et ta place parmi les autres joueurs. Sans inscription.',
  keywords: ['red flag test', 'redflag test', 'test red flag', 'es-tu un red flag', 'red flag'],
  openGraph: {
    title: 'Red Flag Test : es-tu un red flag ?',
    description: 'Le test gratuit et anonyme : ton score de red flag en pourcentage, et ta place parmi les autres.',
    url: '/redflagtest',
  },
  /*
   * Ouvert aux moteurs : le questionnaire est écrit. Il était fermé tant que
   * la page n'aurait annoncé que « le test n'a pas encore de questions ».
   *
   * L'adresse canonique est indispensable, pas décorative. Le layout racine
   * déclare `canonical: '/'`, dont hérite toute route qui ne dit rien : sans
   * cette ligne, /redflagtest se présenterait à Google comme un doublon de
   * l'accueil, et lever le `noindex` n'aurait rien changé. Les autres jeux
   * déclarent tous la leur, pour la même raison.
   *
   * Les résultats partagés (`r/[code]`) restent fermés : ils portent leur
   * propre règle, qui prime sur celle-ci.
   */
  alternates: alternances('fr', '/redflagtest'),
};

export default function RedflagtestLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <FeuillesRft />
      {children}
    </>
  );
}
