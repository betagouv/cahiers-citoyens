-- Les comptes précalculés du Grand Débat distinguent les comptes rendus de
-- réunions locales : `report_count` compte, parmi les contributions de
-- `contribution_count`, celles d'un formulaire `local_meeting_report`. Les
-- suggestions de mots et de lieux comptent ainsi la seule source choisie :
-- contributions en ligne (`contribution_count - report_count`) ou comptes
-- rendus (`report_count`). Mêmes lignes et mêmes index qu'avant.
DROP MATERIALIZED VIEW debate_word_counts;--> statement-breakpoint
CREATE MATERIALIZED VIEW debate_word_counts AS
SELECT
  CASE WHEN grouping(c.department_code) = 1 THEN 'FR' ELSE c.department_code END AS scope,
  w.lexeme AS word,
  fold_accents(w.lexeme) AS search_word,
  keyword_stem(w.lexeme) AS stem,
  count(*)::integer AS contribution_count,
  (count(*) FILTER (WHERE f.kind = 'local_meeting_report'))::integer AS report_count
FROM debate_contributions c
JOIN debate_forms f ON f.id = c.form_id
CROSS JOIN LATERAL unnest(c.words) AS w
WHERE c.hidden_at IS NULL
GROUP BY GROUPING SETS ((c.department_code, w.lexeme), (w.lexeme))
HAVING grouping(c.department_code) = 1 OR c.department_code IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX debate_word_counts_scope_word_idx ON debate_word_counts (scope, word);--> statement-breakpoint
CREATE INDEX debate_word_counts_scope_search_word_idx ON debate_word_counts (scope, search_word text_pattern_ops);--> statement-breakpoint
CREATE INDEX debate_word_counts_scope_stem_idx ON debate_word_counts (scope, stem);--> statement-breakpoint
CREATE INDEX "debate_word_counts_search_word_trgm_idx" ON "debate_word_counts" USING gin ("search_word" gin_trgm_ops) WHERE "scope" = 'FR';--> statement-breakpoint
DROP MATERIALIZED VIEW debate_stem_counts;--> statement-breakpoint
CREATE MATERIALIZED VIEW debate_stem_counts AS
SELECT
  CASE WHEN grouping(c.department_code) = 1 THEN 'FR' ELSE c.department_code END AS scope,
  s.lexeme AS stem,
  count(*)::integer AS contribution_count,
  (count(*) FILTER (WHERE f.kind = 'local_meeting_report'))::integer AS report_count
FROM debate_contributions c
JOIN debate_forms f ON f.id = c.form_id
CROSS JOIN LATERAL unnest(c.search) AS s
WHERE c.hidden_at IS NULL
GROUP BY GROUPING SETS ((c.department_code, s.lexeme), (s.lexeme))
HAVING grouping(c.department_code) = 1 OR c.department_code IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX debate_stem_counts_scope_stem_idx ON debate_stem_counts (scope, stem);--> statement-breakpoint
DROP MATERIALIZED VIEW place_contribution_counts;--> statement-breakpoint
CREATE MATERIALIZED VIEW place_contribution_counts AS
WITH visible AS (
  SELECT c.postal_code, c.department_code,
    (f.kind = 'local_meeting_report')::integer AS is_report
  FROM debate_contributions c
  JOIN debate_forms f ON f.id = c.form_id
  WHERE c.hidden_at IS NULL
),
by_postal_code AS (
  SELECT postal_code, count(*)::integer AS n, sum(is_report)::integer AS r
  FROM visible
  WHERE postal_code IS NOT NULL
  GROUP BY postal_code
),
by_municipality AS (
  SELECT m.insee_code AS place, sum(p.n)::integer AS n, sum(p.r)::integer AS r
  FROM municipalities m
  CROSS JOIN unnest(m.postal_codes) AS pc(postal_code)
  JOIN by_postal_code p ON p.postal_code = pc.postal_code
  GROUP BY m.insee_code
)
SELECT department_code AS place, count(*)::integer AS contribution_count,
  sum(is_report)::integer AS report_count
FROM visible
WHERE department_code IS NOT NULL
GROUP BY department_code
UNION ALL
SELECT place, n, r FROM by_municipality
UNION ALL
(
  SELECT DISTINCT ON (h.old_code) h.old_code, m.n, m.r
  FROM municipality_code_history h
  JOIN by_municipality m ON m.place = h.current_code
  WHERE NOT EXISTS (SELECT 1 FROM municipalities c WHERE c.insee_code = h.old_code)
  ORDER BY h.old_code
);--> statement-breakpoint
CREATE UNIQUE INDEX place_contribution_counts_place_idx ON place_contribution_counts (place);
