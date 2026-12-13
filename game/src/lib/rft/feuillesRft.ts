/**
 * La feuille unique du Red Flag Test, assemblée au build depuis les trois
 * feuilles de `public/rft/`.
 *
 * POURQUOI (2026-12-13)
 *   Le test chargeait trois feuilles (`reset.css`, `flac.css`, `adapter.css`)
 *   puis six petites images appelées par elles (fonds des badges rares,
 *   boutons, curseur du score) : neuf requêtes CDN par premier visiteur, sur
 *   la page qui fait près de la moitié des visites du site. Vercel facture
 *   chaque requête, et le compte a été mis en pause pour dépassement.
 *
 *   Les feuilles d'origine restent intactes dans `public/rft/` — `flac.css`
 *   est la copie conforme de ChadiZarkal/redorgreenorigin, et la remplacer
 *   doit rester une simple écrasure. Ce module en fait une copie de service :
 *   les trois mises bout à bout dans le même ordre, leurs adresses relatives
 *   rendues absolues, et les petites images SVG comme les deux polices
 *   Agdasima (woff2) écrites dans la feuille (`data:`) au lieu d'être
 *   demandées une par une. La feuille pèse ~35 Ko de plus, mais elle est
 *   gardée un an par le navigateur, et le test a besoin des polices dès le
 *   premier affichage de toute façon.
 *
 * Appelé par `next.config.ts`, qui écrit le résultat dans
 * `public/rft/feuilles.css` (ignoré par git) à chaque build et à chaque
 * démarrage du serveur de développement.
 */

import { readFileSync, statSync } from 'fs';
import path from 'path';

/** Les feuilles, dans leur ordre de cascade, avec l'adresse où elles étaient servies. */
export const SOURCES_FEUILLES_RFT = [
  { fichier: 'rft/css/reset.css', adresse: '/rft/css/reset.css' },
  { fichier: 'rft/css/flac.css', adresse: '/rft/css/flac.css' },
  { fichier: 'rft/adapter.css', adresse: '/rft/adapter.css' },
] as const;

/** Une image plus lourde reste un fichier : la recopier dans la feuille alourdirait chaque visite. */
export const TAILLE_MAX_SVG = 4 * 1024;
/** Les deux Agdasima pèsent ~12,5 Ko chacune ; une police plus lourde resterait un fichier. */
export const TAILLE_MAX_POLICE = 16 * 1024;

/**
 * Un SVG en `data:` lisible, plus court qu'en base64. Seuls les caractères
 * qui cassent une URL CSS entre guillemets doubles ou une URL tout court sont
 * échappés.
 */
export function svgEnDonnee(svg: string): string {
  const compact = svg.replace(/\s+/g, ' ').trim().replace(/"/g, "'");
  const echappe = compact.replace(/[%#<>?\[\]\\^`{|}]/g, encodeURIComponent);
  return `data:image/svg+xml,${echappe}`;
}

/**
 * Réécrit les `url(…)` d'une feuille : incluses quand `inclure` rend une
 * adresse `data:` pour le fichier de `public/` visé, absolues sinon.
 */
export function reecrireAdresses(
  css: string,
  adresseFeuille: string,
  inclure: (cheminPublic: string) => string | null,
): string {
  return css.replace(/url\((["']?)([^"')]+)\1\)/g, (tout, _guillemet: string, adresse: string) => {
    if (/^(data:|https?:|\/\/)/.test(adresse)) return tout;
    const absolue = new URL(adresse, `https://site${adresseFeuille}`).pathname;
    return `url("${inclure(absolue) ?? absolue}")`;
  });
}

/** La feuille assemblée, lue depuis le dossier `public/` donné. */
export function assemblerFeuillesRft(dossierPublic: string): string {
  const inclure = (cheminPublic: string): string | null => {
    const fichier = path.join(dossierPublic, cheminPublic);
    try {
      const taille = statSync(fichier).size;
      if (cheminPublic.endsWith('.svg') && taille <= TAILLE_MAX_SVG) {
        return svgEnDonnee(readFileSync(fichier, 'utf8'));
      }
      if (cheminPublic.endsWith('.woff2') && taille <= TAILLE_MAX_POLICE) {
        return `data:font/woff2;base64,${readFileSync(fichier).toString('base64')}`;
      }
    } catch {
      /* Fichier absent : l'adresse reste telle quelle. */
    }
    return null;
  };

  const morceaux = SOURCES_FEUILLES_RFT.map(({ fichier, adresse }) => {
    // `@charset` n'est valide qu'en tête de fichier : il est remis une fois, en haut.
    const css = readFileSync(path.join(dossierPublic, fichier), 'utf8').replace(/^\s*@charset[^;]*;\s*/i, '');
    return `/* ── ${adresse} ── */\n${reecrireAdresses(css, adresse, inclure)}`;
  });

  return [
    '@charset "UTF-8";',
    '/* Fichier généré par src/lib/rft/feuillesRft.ts au build : ne pas modifier.',
    '   Les sources sont public/rft/css/reset.css, public/rft/css/flac.css et',
    '   public/rft/adapter.css. */',
    ...morceaux,
  ].join('\n');
}
