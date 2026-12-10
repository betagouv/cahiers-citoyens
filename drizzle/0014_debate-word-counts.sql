-- Nombre de contributions visibles du Grand Débat qui contiennent chaque mot,
-- tel qu'écrit, par département et pour toute la France ('FR'), comme
-- `word_page_counts` pour les pages. Recalculée par l'import du Grand Débat.
CREATE MATERIALIZED VIEW debate_word_counts AS
SELECT
  CASE WHEN grouping(c.department_code) = 1 THEN 'FR' ELSE c.department_code END AS scope,
  w.lexeme AS word,
  fold_accents(w.lexeme) AS search_word,
  count(*)::integer AS contribution_count
FROM debate_contributions c
CROSS JOIN LATERAL unnest(c.words) AS w
WHERE c.hidden_at IS NULL
GROUP BY GROUPING SETS ((c.department_code, w.lexeme), (w.lexeme))
HAVING grouping(c.department_code) = 1 OR c.department_code IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX debate_word_counts_scope_word_idx ON debate_word_counts (scope, word);--> statement-breakpoint
CREATE INDEX debate_word_counts_scope_search_word_idx ON debate_word_counts (scope, search_word text_pattern_ops);
