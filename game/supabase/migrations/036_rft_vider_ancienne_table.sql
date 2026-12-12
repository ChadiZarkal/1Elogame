-- 036 — Red Flag Test : l'ancienne table des réponses vidée
-- Base principale (Elogame). Suite de la 035, jouée le 2026-12-12 après contrôle :
-- les 3 597 828 réponses recopiées dans `rft_runs.reponses` redonnaient les
-- compteurs de la sauvegarde au chiffre près (81 réponses, 0 écart, hommes et
-- femmes compris).
--
-- 1. Le code d'avant la 035 écrit encore dans `rft_run_answers`. Un
--    déclencheur BEFORE INSERT range chaque réponse dans le tableau de sa
--    partie, la compte, et n'écrit rien dans la table : une partie jouée sur
--    l'ancienne version reste comptée et partageable.
-- 2. `rft_run_answers` est vidée (TRUNCATE ne déclenche pas les retraits : les
--    compteurs ne bougent pas) et ses deux index jamais lus disparaissent.
-- 3. Les fonctions qui la lisaient lisent le tableau.

LOCK TABLE rft_runs IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE rft_run_answers IN ACCESS EXCLUSIVE MODE;

-- Dernière recopie, au cas où une partie serait arrivée depuis la 035.
UPDATE rft_runs r
   SET reponses = a.ids
  FROM (
    SELECT run_id, array_agg(answer_id ORDER BY question_id) AS ids
      FROM rft_run_answers GROUP BY run_id
  ) a
 WHERE a.run_id = r.id AND r.reponses IS NULL;

DROP TRIGGER IF EXISTS rft_compter_ajouts ON rft_run_answers;
DROP TRIGGER IF EXISTS rft_compter_retraits ON rft_run_answers;

CREATE OR REPLACE FUNCTION rft_ranger_reponse()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  sexe TEXT;
BEGIN
  UPDATE rft_runs
     SET reponses = array_append(coalesce(reponses, '{}'), NEW.answer_id)
   WHERE id = NEW.run_id
  RETURNING sex INTO sexe;

  INSERT INTO rft_answer_counts AS c (answer_id, question_id, choix, choix_h, choix_f)
  VALUES (NEW.answer_id, NEW.question_id, 1,
          (sexe IS NOT DISTINCT FROM 'homme')::INT,
          (sexe IS NOT DISTINCT FROM 'femme')::INT)
  ON CONFLICT (answer_id) DO UPDATE
     SET choix   = c.choix   + EXCLUDED.choix,
         choix_h = c.choix_h + EXCLUDED.choix_h,
         choix_f = c.choix_f + EXCLUDED.choix_f;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS rft_ranger_reponse ON rft_run_answers;
CREATE TRIGGER rft_ranger_reponse
  BEFORE INSERT ON rft_run_answers
  FOR EACH ROW EXECUTE FUNCTION rft_ranger_reponse();

TRUNCATE rft_run_answers;
DROP INDEX IF EXISTS rft_run_answers_par_question;
DROP INDEX IF EXISTS rft_run_answers_par_reponse;

COMMENT ON TABLE rft_run_answers IS
  'Vide depuis la migration 036 : les reponses sont dans rft_runs.reponses. Une insertion y est rangee par declencheur.';
COMMENT ON TABLE rft_answer_counts IS
  'Choix de chaque reponse, tenus a jour par declencheur sur rft_runs (reponses).';

CREATE OR REPLACE FUNCTION rft_decompter_partie()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  UPDATE rft_answer_counts c
     SET choix   = c.choix - d.n,
         choix_h = c.choix_h - d.n * (OLD.sex IS NOT DISTINCT FROM 'homme')::INT,
         choix_f = c.choix_f - d.n * (OLD.sex IS NOT DISTINCT FROM 'femme')::INT
    FROM (
      SELECT answer_id, count(*) AS n
        FROM unnest(OLD.reponses) AS u(answer_id)
       GROUP BY answer_id
    ) d
   WHERE c.answer_id = d.answer_id;
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION rft_recompter()
RETURNS BIGINT
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  total BIGINT;
BEGIN
  LOCK TABLE rft_runs IN SHARE ROW EXCLUSIVE MODE;
  DELETE FROM rft_answer_counts;
  INSERT INTO rft_answer_counts (answer_id, question_id, choix, choix_h, choix_f)
  SELECT a.id,
         a.question_id,
         count(*),
         count(*) FILTER (WHERE r.sex = 'homme'),
         count(*) FILTER (WHERE r.sex = 'femme')
    FROM rft_runs r
    CROSS JOIN LATERAL unnest(r.reponses) AS u(answer_id)
    JOIN rft_answers a ON a.id = u.answer_id
   GROUP BY a.id, a.question_id;
  SELECT coalesce(sum(choix), 0) INTO total FROM rft_answer_counts;
  RETURN total;
END;
$$;

REVOKE ALL ON FUNCTION rft_recompter() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION rft_recompter() TO service_role;

-- Les deux replis d'avant la 032, réécrits sur le tableau (le code ne les
-- appelle que si `rft_answer_counts` manque).
CREATE OR REPLACE FUNCTION rft_parts_reponses(p_answer_ids UUID[])
RETURNS TABLE (answer_id UUID, choix BIGINT, total_question BIGINT)
LANGUAGE sql STABLE
SET search_path = public
AS $$
  WITH choisies AS (
    SELECT a.question_id, a.id AS answer_id
      FROM rft_runs r
      CROSS JOIN LATERAL unnest(r.reponses) AS u(id)
      JOIN rft_answers a ON a.id = u.id
  )
  SELECT a.id,
         count(c.answer_id) FILTER (WHERE c.answer_id = a.id),
         count(c.answer_id)
    FROM rft_answers a
    LEFT JOIN choisies c ON c.question_id = a.question_id
   WHERE a.id = ANY(p_answer_ids)
   GROUP BY a.id;
$$;

CREATE OR REPLACE FUNCTION rft_stats_publiques()
RETURNS TABLE (
  question_id UUID, answer_id UUID,
  choix BIGINT, choix_h BIGINT, choix_f BIGINT,
  total BIGINT, total_h BIGINT, total_f BIGINT
)
LANGUAGE sql STABLE
SET search_path = public
AS $$
  WITH donnees AS (
    SELECT a.question_id, a.id AS answer_id, r.sex
      FROM rft_runs r
      CROSS JOIN LATERAL unnest(r.reponses) AS u(id)
      JOIN rft_answers a ON a.id = u.id
  ),
  denominateurs AS (
    SELECT d.question_id,
           count(*)                                  AS total,
           count(*) FILTER (WHERE d.sex = 'homme')   AS total_h,
           count(*) FILTER (WHERE d.sex = 'femme')   AS total_f
      FROM donnees d
     GROUP BY d.question_id
  )
  SELECT a.question_id,
         a.id,
         count(d.answer_id),
         count(d.answer_id) FILTER (WHERE d.sex = 'homme'),
         count(d.answer_id) FILTER (WHERE d.sex = 'femme'),
         coalesce(n.total,   0),
         coalesce(n.total_h, 0),
         coalesce(n.total_f, 0)
    FROM rft_answers a
    LEFT JOIN donnees       d ON d.answer_id   = a.id
    LEFT JOIN denominateurs n ON n.question_id = a.question_id
   GROUP BY a.question_id, a.id, n.total, n.total_h, n.total_f;
$$;
