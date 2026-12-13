import type { MetadataRoute } from 'next';

/**
 * Les robots écartés du site (2026-12-13).
 *
 * Vercel facture chaque requête, robots compris, et a mis le compte en pause
 * pour dépassement du forfait. Ces robots-là n'apportent aucun visiteur :
 * - les collecteurs qui aspirent le web pour entraîner des modèles d'IA ;
 * - les outils SEO (Ahrefs, Semrush, Majestic…), qui explorent tout le site
 *   pour leurs clients, pas pour un moteur de recherche.
 *
 * Restent ouverts : Google, Bing et les autres moteurs, et les robots qui
 * vont chercher une page parce qu'un utilisateur de ChatGPT, Perplexity ou
 * Claude la demande, ou pour citer le site dans leurs réponses
 * (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Claude-SearchBot`…).
 * Les aperçus de liens (WhatsApp, Instagram, X, Discord) ne sont pas touchés.
 *
 * Seuls les robots polis lisent ce fichier ; les autres relèvent du pare-feu
 * de Vercel (règles anti-robots, dans le tableau de bord du projet).
 */
export const ROBOTS_ECARTES = [
  // Collecte pour l'entraînement de modèles d'IA
  'GPTBot',
  'ClaudeBot',
  'anthropic-ai',
  'CCBot',
  'Google-Extended',
  'Applebot-Extended',
  'Bytespider',
  'meta-externalagent',
  'FacebookBot',
  'Amazonbot',
  'cohere-ai',
  'cohere-training-data-crawler',
  'Diffbot',
  'ImagesiftBot',
  'Omgilibot',
  'Timpibot',
  'PanguBot',
  'Kangaroo Bot',
  'AI2Bot',
  // Outils SEO
  'AhrefsBot',
  'SemrushBot',
  'MJ12bot',
  'DotBot',
  'DataForSeoBot',
  'BLEXBot',
  'SeekportBot',
  'PetalBot',
];

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://redorgreen.fr';

  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/jeu',
          '/flagornot',
          '/redflagtest',
          '/redflagtest/stats',
          '/guide',
          '/red-flags',
          '/articles',
          '/classement',
          '/dixmais',
          '/dixmais/leaderboard',
          '/ressources',
          '/observatoire',
          '/a-propos',
          '/methodologie',
          '/sources',
          '/ressources/violentometre',
          '/ressources/consentometre',
          '/ressources/incestometre',
          '/ressources/harcelometre',
          '/ressources/discriminometre',
          '/cgu',
          '/mentions-legales',
          '/confidentialite',
          // La version anglaise, ouverte aux moteurs le 2026-11-14.
          '/en',
        ],
        // Les pages d'état éphémère — /jeu/jouer, /jeu/recap et
        // /flagornot/stats — ne sont pas listées ici : elles portent un
        // `noindex` en métadonnées, que Google doit pouvoir explorer pour le
        // prendre en compte. Les interdire ici l'en empêcherait.
        disallow: ['/admin', '/admin/', '/dixmais/admin', '/api/'],
      },
      { userAgent: ROBOTS_ECARTES, disallow: '/' },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
