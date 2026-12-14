-- Recherche par mot-clé tolérante (docs/search-by-place-and-keyword.md) :
-- accents et casse ignorés, singulier et pluriel, masculin et féminin
-- rapprochés par les racines françaises. `unaccent` passe avant
-- `french_stem` sur les mots accentués : « éducation » et « EDUCATION »
-- donnent tous deux 'educ', « âgée » et « âgés » donnent 'age'.
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
CREATE TEXT SEARCH CONFIGURATION french_folded (COPY = french);--> statement-breakpoint
ALTER TEXT SEARCH CONFIGURATION french_folded
  ALTER MAPPING FOR hword, hword_part, word WITH unaccent, french_stem;--> statement-breakpoint
-- Racine `french_folded` d'un mot déjà découpé (un lexème de `simple`), NULL
-- pour un mot vide (« de », « la »). Même chaîne que `to_tsvector` :
-- `unaccent`, puis `french_stem`, qui passe en minuscules. Le `search_path`
-- de la migration est fixé : depuis Postgres 17, `REFRESH MATERIALIZED VIEW`
-- n'a que `pg_catalog`, où `unaccent` n'est pas.
CREATE FUNCTION keyword_stem(word text) RETURNS text
  LANGUAGE sql STABLE STRICT PARALLEL SAFE
  SET search_path FROM CURRENT
  AS $$ SELECT (ts_lexize('french_stem', unaccent('unaccent', word)))[1] $$;
--> statement-breakpoint
ALTER TABLE "pages" DROP COLUMN "search";--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "search" "tsvector" GENERATED ALWAYS AS (to_tsvector('french_folded', "text")) STORED;--> statement-breakpoint
CREATE INDEX "pages_search_idx" ON "pages" USING gin ("search");--> statement-breakpoint
ALTER TABLE "debate_contributions" ADD COLUMN "search" "tsvector";--> statement-breakpoint
-- Le texte de `words` à l'import : les réponses ouvertes dans l'ordre des
-- colonnes du fichier (`position`), jointes par un saut de ligne. Les
-- positions des mots, qui servent aux expressions, sont donc les mêmes.
UPDATE "debate_contributions" c
SET "search" = to_tsvector('french_folded', a.texts)
FROM (
  SELECT da.contribution_id, string_agg(da.text, E'\n' ORDER BY q.position) AS texts
  FROM debate_answers da
  JOIN debate_questions q ON q.id = da.question_id
  WHERE da.text IS NOT NULL
  GROUP BY da.contribution_id
) a
WHERE a.contribution_id = c.id;--> statement-breakpoint
CREATE INDEX "debate_contributions_search_idx" ON "debate_contributions" USING gin ("search");--> statement-breakpoint
-- Les vues des mots gagnent la racine de chaque mot : une suggestion regroupe
-- les formes d'une racine, le surlignage retrouve les formes d'une racine.
DROP MATERIALIZED VIEW word_page_counts;--> statement-breakpoint
CREATE MATERIALIZED VIEW word_page_counts AS
SELECT
  CASE WHEN grouping(n.department_code) = 1 THEN 'FR' ELSE n.department_code END AS scope,
  w.lexeme AS word,
  fold_accents(w.lexeme) AS search_word,
  keyword_stem(w.lexeme) AS stem,
  count(*)::integer AS page_count
FROM pages p
JOIN notebooks n ON n.id = p.notebook_id
CROSS JOIN LATERAL unnest(p.words) AS w
WHERE n.status = 'published' AND p.hidden_at IS NULL
GROUP BY GROUPING SETS ((n.department_code, w.lexeme), (w.lexeme))
HAVING grouping(n.department_code) = 1 OR n.department_code IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX word_page_counts_scope_word_idx ON word_page_counts (scope, word);--> statement-breakpoint
CREATE INDEX word_page_counts_scope_search_word_idx ON word_page_counts (scope, search_word text_pattern_ops);--> statement-breakpoint
CREATE INDEX word_page_counts_scope_stem_idx ON word_page_counts (scope, stem);--> statement-breakpoint
DROP MATERIALIZED VIEW debate_word_counts;--> statement-breakpoint
CREATE MATERIALIZED VIEW debate_word_counts AS
SELECT
  CASE WHEN grouping(c.department_code) = 1 THEN 'FR' ELSE c.department_code END AS scope,
  w.lexeme AS word,
  fold_accents(w.lexeme) AS search_word,
  keyword_stem(w.lexeme) AS stem,
  count(*)::integer AS contribution_count
FROM debate_contributions c
CROSS JOIN LATERAL unnest(c.words) AS w
WHERE c.hidden_at IS NULL
GROUP BY GROUPING SETS ((c.department_code, w.lexeme), (w.lexeme))
HAVING grouping(c.department_code) = 1 OR c.department_code IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX debate_word_counts_scope_word_idx ON debate_word_counts (scope, word);--> statement-breakpoint
CREATE INDEX debate_word_counts_scope_search_word_idx ON debate_word_counts (scope, search_word text_pattern_ops);--> statement-breakpoint
CREATE INDEX debate_word_counts_scope_stem_idx ON debate_word_counts (scope, stem);--> statement-breakpoint
-- Pages publiées et non masquées qui contiennent chaque racine de
-- `pages.search`, par département et pour toute la France ('FR') : le
-- nombre de résultats d'un mot-clé d'un seul mot.
CREATE MATERIALIZED VIEW stem_page_counts AS
SELECT
  CASE WHEN grouping(n.department_code) = 1 THEN 'FR' ELSE n.department_code END AS scope,
  s.lexeme AS stem,
  count(*)::integer AS page_count
FROM pages p
JOIN notebooks n ON n.id = p.notebook_id
CROSS JOIN LATERAL unnest(p.search) AS s
WHERE n.status = 'published' AND p.hidden_at IS NULL
GROUP BY GROUPING SETS ((n.department_code, s.lexeme), (s.lexeme))
HAVING grouping(n.department_code) = 1 OR n.department_code IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX stem_page_counts_scope_stem_idx ON stem_page_counts (scope, stem);--> statement-breakpoint
-- Même compte pour les contributions visibles du Grand Débat.
CREATE MATERIALIZED VIEW debate_stem_counts AS
SELECT
  CASE WHEN grouping(c.department_code) = 1 THEN 'FR' ELSE c.department_code END AS scope,
  s.lexeme AS stem,
  count(*)::integer AS contribution_count
FROM debate_contributions c
CROSS JOIN LATERAL unnest(c.search) AS s
WHERE c.hidden_at IS NULL
GROUP BY GROUPING SETS ((c.department_code, s.lexeme), (s.lexeme))
HAVING grouping(c.department_code) = 1 OR c.department_code IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX debate_stem_counts_scope_stem_idx ON debate_stem_counts (scope, stem);--> statement-breakpoint
CREATE OR REPLACE FUNCTION refresh_search_counts() RETURNS void
  LANGUAGE plpgsql
  AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY word_page_counts;
  REFRESH MATERIALIZED VIEW CONCURRENTLY stem_page_counts;
  REFRESH MATERIALIZED VIEW CONCURRENTLY place_page_counts;
END
$$;
