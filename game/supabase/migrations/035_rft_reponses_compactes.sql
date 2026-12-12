-- 035 — Red Flag Test : les réponses d'une partie rangées dans la partie
-- Base principale (Elogame). Première des deux étapes ; la 036 vide l'ancienne table.
--
-- POURQUOI
--   `rft_run_answers` gardait une ligne par réponse : trois UUID, une clé
--   primaire et deux index jamais lus. 3,6 millions de lignes pour 92 000
--   parties, 565 Mo sur 673, au-delà des 500 Mo de l'offre gratuite. Les 39
--   réponses d'une partie tiennent dans un tableau de `rft_runs` : environ
--   0,7 Ko par partie au lieu de 6.
--
-- CE QUI NE CHANGE PAS
--   Les statistiques globales (`rft_answer_counts`). Elles sont copiées dans
--   `sauvegarde.rft_answer_counts_20261212` avant tout, puis comparées au
--   chiffre près après la recopie.
--
-- CETTE ÉTAPE NE SUPPRIME RIEN
--   1. Colonne `rft_runs.reponses` (identifiants des réponses choisies).
--   2. Déclencheur qui compte une nouvelle partie depuis ce tableau. Il ne
--      réagit qu'aux INSERT : la recopie des anciennes parties (des UPDATE) ne
--      compte rien deux fois.
--   3. `rft_decompter_partie` et `rft_recompter` lisent le tableau, et
--      l'ancienne table pour les parties qui n'en ont pas encore.
--   Les anciens déclencheurs de `rft_run_answers` restent en place : le code
--   d'avant continue de fonctionner et d'être compté.

CREATE SCHEMA IF NOT EXISTS sauvegarde;
CREATE TABLE IF NOT EXISTS sauvegarde.rft_answer_counts_20261212 AS
  SELECT * FROM rft_answer_counts;

ALTER TABLE rft_runs ADD COLUMN IF NOT EXISTS reponses UUID[];
COMMENT ON COLUMN rft_runs.reponses IS
  'Identifiants des reponses choisies (rft_answers.id). La question se deduit de la reponse.';

-- Une partie enregistrée avec ses réponses : +1 à chacune, par sexe.
CREATE OR REPLACE FUNCTION rft_compter_partie()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.reponses IS NULL OR cardinality(NEW.reponses) = 0 THEN
    RETURN NULL;
  END IF;
  INSERT INTO rft_answer_counts AS c (answer_id, question_id, choix, choix_h, choix_f)
  SELECT a.id,
         a.question_id,
         count(*),
         count(*) FILTER (WHERE NEW.sex = 'homme'),
         count(*) FILTER (WHERE NEW.sex = 'femme')
    FROM unnest(NEW.reponses) AS u(answer_id)
    JOIN rft_answers a ON a.id = u.answer_id
   GROUP BY a.id, a.question_id
   ORDER BY a.id
  ON CONFLICT (answer_id) DO UPDATE
     SET choix   = c.choix   + EXCLUDED.choix,
         choix_h = c.choix_h + EXCLUDED.choix_h,
         choix_f = c.choix_f + EXCLUDED.choix_f;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS rft_compter_partie ON rft_runs;
CREATE TRIGGER rft_compter_partie
  AFTER INSERT ON rft_runs
  FOR EACH ROW EXECUTE FUNCTION rft_compter_partie();

-- Une partie supprimée : -1 à chacune de ses réponses, d'où qu'elles viennent.
CREATE OR REPLACE FUNCTION rft_decompter_partie()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  UPDATE rft_answer_counts c
     SET choix   = c.choix - d.n,
         -- `IS NOT DISTINCT FROM` et non `=` : une partie sans sexe donnerait
         -- NULL, et le compteur avec lui.
         choix_h = c.choix_h - d.n * (OLD.sex IS NOT DISTINCT FROM 'homme')::INT,
         choix_f = c.choix_f - d.n * (OLD.sex IS NOT DISTINCT FROM 'femme')::INT
    FROM (
      SELECT x.answer_id, count(*) AS n
        FROM (
          SELECT unnest(OLD.reponses) AS answer_id
          UNION ALL
          SELECT ra.answer_id FROM rft_run_answers ra
           WHERE ra.run_id = OLD.id AND OLD.reponses IS NULL
        ) x
       GROUP BY x.answer_id
    ) d
   WHERE c.answer_id = d.answer_id;
  RETURN OLD;
END;
$$;

-- Reconstruit les compteurs depuis les parties : le tableau quand il existe,
-- l'ancienne table sinon.
CREATE OR REPLACE FUNCTION rft_recompter()
RETURNS BIGINT
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  total BIGINT;
BEGIN
  LOCK TABLE rft_runs IN SHARE ROW EXCLUSIVE MODE;
  LOCK TABLE rft_run_answers IN SHARE ROW EXCLUSIVE MODE;
  DELETE FROM rft_answer_counts;
  INSERT INTO rft_answer_counts (answer_id, question_id, choix, choix_h, choix_f)
  SELECT a.id,
         a.question_id,
         count(*),
         count(*) FILTER (WHERE x.sex = 'homme'),
         count(*) FILTER (WHERE x.sex = 'femme')
    FROM (
      SELECT unnest(r.reponses) AS answer_id, r.sex
        FROM rft_runs r WHERE r.reponses IS NOT NULL
      UNION ALL
      SELECT ra.answer_id, r.sex
        FROM rft_run_answers ra JOIN rft_runs r ON r.id = ra.run_id
       WHERE r.reponses IS NULL
    ) x
    JOIN rft_answers a ON a.id = x.answer_id
   GROUP BY a.id, a.question_id;
  SELECT coalesce(sum(choix), 0) INTO total FROM rft_answer_counts;
  RETURN total;
END;
$$;

REVOKE ALL ON FUNCTION rft_recompter() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION rft_recompter() TO service_role;
