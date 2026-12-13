/**
 * @file page.test.tsx
 * @description Red Flag Test — ce que la page dit avant que le questionnaire
 * ne soit chargé.
 *
 * Le questionnaire arrive par `fetch`, après l'hydratation. Tant qu'il n'est
 * pas là, le HTML ne contenait que « Red Flag Test — Chargement… » : quatorze
 * mots, sur la page qui doit se classer pour « red flag test ». Ce test garde
 * la présentation dans le premier rendu, requête en suspens — c'est l'état
 * exact que voit un robot d'indexation au premier passage.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

// La base ne répond pas au rendu : la page part sans questionnaire, et le
// navigateur le demandera lui-même (cas de repli).
vi.mock('@/lib/rft/quizPublic', () => ({ quizPourLaPage: async () => null }));

import RedflagtestPage from '@/app/redflagtest/page';
import { Quiz } from '@/app/redflagtest/Quiz';

describe('Red Flag Test — premier rendu', () => {
  beforeEach(() => {
    // Une requête qui ne répond jamais : le questionnaire reste en chargement.
    global.fetch = vi.fn(() => new Promise(() => {})) as unknown as typeof fetch;
  });

  it('présente le test avant que le questionnaire soit chargé', async () => {
    render(await RedflagtestPage());

    expect(screen.getByText('Chargement…')).toBeDefined();
    expect(screen.getByRole('heading', { level: 2, name: /Le Red Flag Test, c.est quoi/ })).toBeDefined();
    expect(screen.getByText(/ton score de red flag en pourcentage/)).toBeDefined();
  });

  it('mène à la définition et aux réponses des autres joueurs', async () => {
    render(await RedflagtestPage());

    const liens = Array.from(document.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(liens).toContain('/guide');
    expect(liens).toContain('/redflagtest/stats');
  });

  it('balise la page comme un quiz', async () => {
    const { container } = render(await RedflagtestPage());

    const blocs = Array.from(container.querySelectorAll('script[type="application/ld+json"]'))
      .map((s) => JSON.parse(s.textContent ?? '{}'));
    const types = blocs.flatMap((b) => (b['@graph'] ?? [b]).map((x: { '@type': string }) => x['@type']));
    expect(types).toContain('Quiz');
  });

  it('demande le questionnaire au réseau quand la page ne l’a pas', async () => {
    render(await RedflagtestPage());
    expect(global.fetch).toHaveBeenCalledWith('/api/redflagtest/quiz?lang=fr');
  });
});

describe('Red Flag Test — questionnaire écrit dans la page', () => {
  it('ne le redemande pas au réseau', async () => {
    global.fetch = vi.fn(() => new Promise(() => {})) as unknown as typeof fetch;
    const quizInitial = {
      questions: [{
        id: 'q1', texte: 'Question une', precision: null,
        reponses: [{ id: 'a1', texte: 'Oui', indice: 2 }, { id: 'a2', texte: 'Non', indice: 0 }],
      }],
      verdicts: [],
    } as unknown as Parameters<typeof Quiz>[0] extends infer P ? P extends { quizInitial?: infer Q } ? Q : never : never;

    render(<Quiz quizInitial={quizInitial} />);

    // Sans profil connu, le questionnaire passe à l'étape de profil.
    await waitFor(() => expect(document.querySelector('#rft-sexe')).not.toBeNull());
    expect(global.fetch).not.toHaveBeenCalledWith(expect.stringContaining('/api/redflagtest/quiz'));
  });
});
