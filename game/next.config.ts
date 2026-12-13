import type { NextConfig } from "next";
import { createHash } from "crypto";
import { readFileSync, writeFileSync } from "fs";
import path from "path";

import { assemblerFeuillesRft } from "./src/lib/rft/feuillesRft";

/*
 * LA FEUILLE DU RED FLAG TEST, ASSEMBLÉE ICI (2026-12-13).
 *
 * Les trois feuilles de `public/rft/` et les petites images qu'elles appellent
 * sont réunies en un seul fichier, `public/rft/feuilles.css` (ignoré par git) :
 * neuf requêtes CDN de moins par premier visiteur du test. Le pourquoi et le
 * comment sont dans `src/lib/rft/feuillesRft.ts`.
 *
 * Écrite à chaque chargement de cette configuration — `next build` comme
 * `next dev` —, donc jamais en retard sur ses sources. Le fichier n'est
 * réécrit que s'il a changé : plusieurs processus chargent la configuration.
 *
 * SON EMPREINTE
 *   Elle est servie sous une adresse fixe, et le service worker sert ce genre
 *   de fichier depuis son cache avant de le rafraîchir : un navigateur qui
 *   avait déjà visité le test recevait le nouveau HTML avec l'ancienne
 *   feuille. Le layout du test ajoute cette empreinte à son adresse (`?v=…`) :
 *   elle change quand la feuille change, et seulement alors.
 *
 * Calculée ici plutôt qu'au rendu : les fonctions serverless de Vercel n'ont
 * pas `public/` dans leur système de fichiers, le build si.
 */
const empreinteFeuillesRft = (() => {
  const dossierPublic = path.join(process.cwd(), "public");
  const feuille = assemblerFeuillesRft(dossierPublic);
  const cible = path.join(dossierPublic, "rft", "feuilles.css");
  let actuelle: string | null = null;
  try {
    actuelle = readFileSync(cible, "utf8");
  } catch {
    /* Pas encore écrite. */
  }
  if (actuelle !== feuille) {
    try {
      writeFileSync(cible, feuille);
    } catch {
      /* Un autre processus l'écrit au même instant, avec le même contenu. */
    }
  }
  return createHash("sha256").update(feuille).digest("hex").slice(0, 12);
})();

const nextConfig: NextConfig = {
  env: {
    RFT_VERSION_FEUILLES: empreinteFeuillesRft,
  },

  // Performance
  compress: true,
  poweredByHeader: false,

  // Tree-shake barrel imports (lucide-react already optimized by default)
  experimental: {
    optimizePackageImports: ['framer-motion'],
    /* La feuille du site écrite dans la page plutôt que servie à part : une
       requête CDN de moins par première visite (2026-12-13, compte mis en
       pause par Vercel pour dépassement du forfait de requêtes). Environ
       21 Ko compressés de plus par page chargée en entier ; les navigations
       internes, elles, ne la renvoient pas. */
    inlineCss: true,
  },

  // Image optimization
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days
  },

  // Security + caching headers
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      /*
       * LE CACHE DES FICHIERS DE `public/` (2026-11-14).
       *
       * Vercel les sert par défaut en `max-age=0, must-revalidate` : chaque
       * usage repasse par le CDN, et chaque passage est une requête facturée
       * (forfait CDN). Le service worker aggravait la chose : il rafraîchit
       * ces fichiers en arrière-plan à chaque affichage. Mesuré sur
       * redorgreen.fr : sur une visite de retour de cinq pages, 21 requêtes
       * pour le seul logo, l'icône et les feuilles, polices et images du Red
       * Flag Test — plus que tout le reste réuni (13).
       *
       * Avec une durée de vie, le navigateur (et le service worker, dont le
       * `fetch` passe par le même cache) les garde sans rien demander.
       */
      {
        /* Les feuilles du Red Flag Test portent leur empreinte (`?v=…`, voir
           `empreinteFeuillesRft`) : une nouvelle version change d'adresse. */
        source: '/rft/:fichier(.*\\.css)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        // Les polices ne changent jamais sous le même nom.
        source: '/rft/fnt/:fichier*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        /* Images sans empreinte : une semaine. Un dessin modifié met au plus
           ce temps à remplacer l'ancien chez un visiteur qui revient. */
        source: '/rft/img/:fichier*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      },
      {
        source: '/:fichier(logo-rog-new\\.svg|icon\\.svg|apple-icon\\.png|icon-.*\\.(?:png|svg)|screenshot-.*\\.png)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      },
      {
        /* `immutable` a été retiré : le manifeste change (icônes, raccourcis,
           couleurs), et un client qui le tenait pour immuable gardait pendant
           24 h une définition d'application périmée — sans moyen de la purger.
           `must-revalidate` laisse le cache servir vite mais revalider. */
        source: '/manifest.json',
        headers: [
          /* Une journée plutôt qu'une heure (2026-12-13) : Chrome sur Android
             relit le manifeste à chaque page ouverte pour savoir si le site
             peut s'installer, et chaque relecture était une requête CDN
             facturée. Un manifeste modifié met au plus un jour à arriver. */
          { key: 'Cache-Control', value: 'public, max-age=86400, must-revalidate' },
        ],
      },
      {
        /* Le service worker ne doit jamais être servi depuis le cache : une
           version figée continuerait à distribuer l'ancienne coquille
           applicative à tous les visiteurs déjà installés. */
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/sitemap.xml',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=3600, s-maxage=86400' },
        ],
      },
    ];
  },

  async redirects() {
    return [
      // www.redorgreen.fr servait le site en 200. Les pages y déclaraient bien
      // redorgreen.fr comme adresse canonique, mais Google devait deviner ;
      // une redirection permanente le lui dit, et regroupe les liens entrants.
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.redorgreen.fr' }],
        destination: 'https://redorgreen.fr/:path*',
        permanent: true,
      },
      // `/redflag` ne portait qu'un titre et un bouton menant à `/jeu` : une
      // page de porte, sans contenu propre, que les consignes qualité de Google
      // désignent explicitement. Redirigée en permanent plutôt que supprimée,
      // pour conserver les liens entrants existants. Elle mène au guide, qui
      // définit le terme : quelqu'un qui tape « /redflag » cherche ce que le
      // mot veut dire, pas un duel.
      { source: '/redflag', destination: '/guide', permanent: true },
      // Flash Flag a été retiré : ses tables n'avaient jamais été créées en
      // production, le jeu ne pouvait donc pas fonctionner. Ses liens de
      // session étaient faits pour être envoyés — il en circule forcément.
      // Ils mènent à l'accueil plutôt qu'à une page d'erreur.
      { source: '/flashflag', destination: '/', permanent: true },
      { source: '/flashflag/:path*', destination: '/', permanent: true },
      { source: '/admin/flashflag', destination: '/admin', permanent: true },
    ];
  },

  // Redirect trailing slashes
  trailingSlash: false,
};

export default nextConfig;
