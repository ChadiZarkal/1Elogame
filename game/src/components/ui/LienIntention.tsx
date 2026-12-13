'use client';

/**
 * @module components/ui/LienIntention
 * Le lien du site : il ne précharge rien. La page visée est demandée au clic,
 * en une seule requête.
 *
 * POURQUOI
 *   Par défaut, Next précharge chaque page dont un lien entre dans l'écran —
 *   menu, cartes de l'accueil, pied de page. Mesuré le 2026-11-06 sur
 *   redorgreen.fr : une visite de l'accueil faisait 77 requêtes à Vercel, dont
 *   41 préchargements de pages que le visiteur n'ouvrirait pour la plupart
 *   jamais. Vercel facture chaque requête (forfait CDN).
 *
 * PLUS DE PRÉCHARGEMENT DU TOUT (2026-12-13)
 *   La première version préchargeait encore « à l'intention » (doigt posé,
 *   survol, focus). Mesuré en `next start` : un seul toucher sur la carte du
 *   Red Flag Test partait en SIX requêtes `?_rsc`. Next 16 précharge segment
 *   par segment (`_tree`, `_head`, `_index`, le layout, la page), et le clic
 *   qui suit de quelques millisecondes repart quand même chercher la page,
 *   le préchargement n'ayant pas eu le temps d'aboutir. Sans préchargement,
 *   la même navigation coûte une requête. Le compte du site a été mis en
 *   pause par Vercel pour dépassement du forfait de requêtes : le gain de
 *   quelques dizaines de millisecondes ne valait pas cinq requêtes par clic.
 *
 * Un `prefetch` passé explicitement est respecté tel quel. Le nom du composant
 * est resté : 49 fichiers l'importent, et la consigne « tout lien interne
 * passe par ce composant » vaut toujours.
 */

import NextLink from 'next/link';
import type { ComponentProps } from 'react';

type Props = ComponentProps<typeof NextLink>;

export default function LienIntention({ prefetch, ...rest }: Props) {
  return <NextLink {...rest} prefetch={prefetch !== undefined ? prefetch : false} />;
}
