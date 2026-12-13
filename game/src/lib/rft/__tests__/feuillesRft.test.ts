/**
 * @file feuillesRft.test.ts
 * @description La feuille unique du Red Flag Test : les trois feuilles dans
 * l'ordre, leurs adresses rendues absolues, les petites images SVG incluses.
 */

import { describe, it, expect } from 'vitest';
import path from 'path';
import { assemblerFeuillesRft, reecrireAdresses, svgEnDonnee } from '../feuillesRft';

const PUBLIC = path.join(process.cwd(), 'public');

describe('reecrireAdresses', () => {
  const lire = (chemin: string) =>
    chemin === '/rft/img/petit.svg' ? svgEnDonnee('<svg fill="#f00"/>') : null;

  it('rend absolue une adresse relative à la feuille', () => {
    expect(reecrireAdresses('a{src:url("../fnt/x.woff2")}', '/rft/css/flac.css', lire)).toBe(
      'a{src:url("/rft/fnt/x.woff2")}',
    );
    expect(reecrireAdresses("a{b:url('./img/gros.svg')}", '/rft/adapter.css', lire)).toBe(
      'a{b:url("/rft/img/gros.svg")}',
    );
  });

  it('inclut ce que la fonction d’inclusion sait inclure', () => {
    const css = reecrireAdresses('a{b:url(./../img/petit.svg)}', '/rft/css/flac.css', lire);
    expect(css).toBe(`a{b:url("${svgEnDonnee('<svg fill="#f00"/>')}")}`);
    expect(css).not.toContain('#');
  });

  it('laisse les adresses déjà absolues ou externes', () => {
    const css = 'a{b:url("data:image/png;base64,AA");c:url(https://x.fr/y.png)}';
    expect(reecrireAdresses(css, '/rft/css/flac.css', lire)).toBe(css);
  });
});

describe('assemblerFeuillesRft (fichiers réels)', () => {
  const feuille = assemblerFeuillesRft(PUBLIC);

  it('garde l’ordre de cascade reset → flac → adapter', () => {
    const i = (s: string) => feuille.indexOf(s);
    expect(i('/* ── /rft/css/reset.css ── */')).toBeGreaterThan(-1);
    expect(i('/* ── /rft/css/reset.css ── */')).toBeLessThan(i('/* ── /rft/css/flac.css ── */'));
    expect(i('/* ── /rft/css/flac.css ── */')).toBeLessThan(i('/* ── /rft/adapter.css ── */'));
  });

  it('ne garde qu’un @charset, en tête', () => {
    expect(feuille.startsWith('@charset "UTF-8";')).toBe(true);
    expect(feuille.match(/@charset/g)).toHaveLength(1);
  });

  it('n’appelle plus aucune image ni police woff2 du test', () => {
    expect(feuille).not.toMatch(/url\("\/rft\/img\//);
    expect(feuille).not.toMatch(/url\("[^"]*\.woff2"\)/);
    expect(feuille).not.toMatch(/url\(["']?\.\.?\//);
    expect(feuille.match(/url\("data:font\/woff2;base64,/g)).toHaveLength(2);
    // Le repli woff (navigateurs sans woff2) reste un fichier, en adresse absolue.
    expect(feuille).toContain('url("/rft/fnt/Agdasima-Regular.woff")');
  });
});

describe('pictogrammes de l’étape de profil (redflagtest/symboles.ts)', () => {
  it('sont les copies exactes des fichiers de public/rft/img', async () => {
    const { readFileSync } = await import('fs');
    const { SYMBOLE_AGE, SYMBOLE_SEXE } = await import('@/app/redflagtest/symboles');
    const fichier = (nom: string) => readFileSync(path.join(PUBLIC, 'rft', 'img', nom), 'utf8');
    expect(SYMBOLE_SEXE).toBe(svgEnDonnee(fichier('symbol-gender.svg')));
    expect(SYMBOLE_AGE).toBe(svgEnDonnee(fichier('symbol-age.svg')));
  });
});
