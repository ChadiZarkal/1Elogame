/**
 * @module redflagtest/FeuillesRft
 * La feuille du Red Flag Test, partagée par la version française
 * (`app/redflagtest/layout.tsx`) et la version anglaise
 * (`app/en/redflagtest/layout.tsx`). Le pourquoi du `<link>` et de
 * l'empreinte est écrit dans le layout français.
 *
 * Une seule feuille depuis le 2026-12-13 : `public/rft/feuilles.css`, assemblée
 * au build depuis les trois d'origine (`src/lib/rft/feuillesRft.ts`). Trois
 * feuilles et six images de moins à demander au CDN par premier visiteur.
 */

/** L'empreinte du contenu de la feuille, calculée au build (`next.config.ts`). */
const VERSION_FEUILLES = process.env.RFT_VERSION_FEUILLES ?? 'dev';

export const ADRESSE_FEUILLE_RFT = `/rft/feuilles.css?v=${VERSION_FEUILLES}`;

export function FeuillesRft() {
  /* Un <link> et non un import, délibérément : un import ferait réécrire les
     URL d'assets par Next et mêlerait la feuille à celle du site, alors
     qu'elle ne doit s'appliquer qu'aux routes du test. */
  return <link rel="stylesheet" href={ADRESSE_FEUILLE_RFT} />;
}
