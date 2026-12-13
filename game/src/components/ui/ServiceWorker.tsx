'use client';

import { useEffect } from 'react';

/**
 * Enregistre `public/sw.js`, seulement dans l'application installée.
 *
 * Monté dans le gabarit racine, sans rien rendre. L'enregistrement attend le
 * chargement complet : le service worker n'a aucun rôle à jouer au premier
 * affichage, et le démarrer plus tôt le met en concurrence avec les requêtes
 * qui, elles, peignent l'écran.
 *
 * SEULEMENT INSTALLÉE (2026-12-13)
 *   Le service worker existe pour une raison : l'application installée sur
 *   l'écran d'accueil ouvrait le dinosaure de Chrome au premier creux de
 *   réseau (voir l'en-tête de `public/sw.js`). Dans un onglet, la barre
 *   d'adresse permet de recharger, et le service worker n'apportait rien —
 *   mais il coûtait des requêtes au CDN : `sw.js` et la page hors ligne à
 *   chaque nouveau visiteur, puis une vérification de `sw.js` à chaque
 *   ouverture du site. Le compte a été mis en pause par Vercel pour
 *   dépassement du forfait de requêtes.
 *
 *   Il n'est donc plus posé que lorsque le site tourne en mode application
 *   (`display-mode: standalone`, ou `navigator.standalone` sur iOS). Dans un
 *   onglet, un service worker posé par une version précédente est retiré : il
 *   continuerait sinon à vérifier `sw.js` à chaque visite. L'application
 *   installée, elle, le repose à son prochain lancement.
 *
 * En développement l'enregistrement est sauté : le cache masquerait les
 * modifications à chaud. Tout service worker déjà posé sur `localhost` par une
 * session précédente est au contraire retiré, sans quoi il survit au
 * changement de branche et sert une version périmée du jeu.
 */

/** Le site tourne-t-il comme application installée ? */
export function estApplicationInstallee(): boolean {
  if (typeof window === 'undefined') return false;
  const ios = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const modes = ['standalone', 'fullscreen', 'minimal-ui'];
  return ios || modes.some((mode) => window.matchMedia?.(`(display-mode: ${mode})`).matches);
}

function retirerTout() {
  navigator.serviceWorker.getRegistrations().then(
    (registrations) => registrations.forEach((registration) => registration.unregister()),
    () => {},
  );
}

export function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    if (process.env.NODE_ENV !== 'production' || !estApplicationInstallee()) {
      retirerTout();
      return;
    }

    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* Navigation privée, réglages bloquants : l'application fonctionne
           sans, elle perd seulement son mode hors ligne. */
      });
    };

    if (document.readyState === 'complete') {
      register();
      return;
    }

    window.addEventListener('load', register);
    return () => window.removeEventListener('load', register);
  }, []);

  return null;
}
