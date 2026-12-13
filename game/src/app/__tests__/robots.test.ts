/**
 * @file robots.test.ts
 * @description Les collecteurs d'IA et les outils SEO sont écartés ; les
 * moteurs de recherche et les robots qui citent le site restent ouverts.
 */

import { describe, it, expect } from 'vitest';
import robots, { ROBOTS_ECARTES } from '../robots';

describe('robots.txt', () => {
  const regles = [robots().rules].flat();

  it('ferme tout le site aux robots écartés', () => {
    const fermee = regles.find((r) => Array.isArray(r.userAgent));
    expect(fermee?.disallow).toBe('/');
    expect(fermee?.userAgent).toEqual(ROBOTS_ECARTES);
    expect(ROBOTS_ECARTES).toEqual(expect.arrayContaining(['GPTBot', 'CCBot', 'AhrefsBot', 'SemrushBot']));
  });

  it('laisse ouverts les moteurs et les robots de recherche des assistants', () => {
    for (const ouvert of ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot', 'Claude-User']) {
      expect(ROBOTS_ECARTES).not.toContain(ouvert);
    }
    expect(regles.find((r) => r.userAgent === '*')?.allow).toContain('/');
  });
});
