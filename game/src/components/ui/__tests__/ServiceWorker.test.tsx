/**
 * @file ServiceWorker.test.tsx
 * @description Le service worker n'est posé que dans l'application installée ;
 * dans un onglet, il est retiré (il coûtait des requêtes CDN à chaque visite).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { ServiceWorker, estApplicationInstallee } from '../ServiceWorker';

function poserModeAffichage(standalone: boolean) {
  window.matchMedia = vi.fn((requete: string) => ({
    matches: standalone && requete.includes('standalone'),
    media: requete,
  })) as unknown as typeof window.matchMedia;
}

describe('ServiceWorker', () => {
  const register = vi.fn(() => Promise.resolve());
  const unregister = vi.fn();
  const matchMediaAvant = window.matchMedia;

  beforeEach(() => {
    register.mockClear();
    unregister.mockClear();
    vi.stubEnv('NODE_ENV', 'production');
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register, getRegistrations: () => Promise.resolve([{ unregister }]) },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    window.matchMedia = matchMediaAvant;
  });

  it('reconnaît l’application installée', () => {
    poserModeAffichage(true);
    expect(estApplicationInstallee()).toBe(true);
    poserModeAffichage(false);
    expect(estApplicationInstallee()).toBe(false);
  });

  it('dans un onglet : ne pose rien et retire l’ancien', async () => {
    poserModeAffichage(false);
    render(<ServiceWorker />);
    await vi.waitFor(() => expect(unregister).toHaveBeenCalled());
    expect(register).not.toHaveBeenCalled();
  });

  it('dans l’application installée : le pose', () => {
    poserModeAffichage(true);
    render(<ServiceWorker />);
    expect(register).toHaveBeenCalledWith('/sw.js');
  });
});
