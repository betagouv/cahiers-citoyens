ALTER TABLE "pages" ADD COLUMN "hidden_at" timestamp with time zone;--> statement-breakpoint
-- Une page masquée sort des comptes de la recherche, comme une page d'un
-- cahier retiré : les deux vues de 0004 et 0009, plus `hidden_at is null`.
DROP MATERIALIZED VIEW word_page_counts;--> statement-breakpoint
CREATE MATERIALIZED VIEW word_page_counts AS
SELECT
  CASE WHEN grouping(n.department_code) = 1 THEN 'FR' ELSE n.department_code END AS scope,
  w.lexeme AS word,
  fold_accents(w.lexeme) AS search_word,
  count(*)::integer AS page_count
FROM pages p
JOIN notebooks n ON n.id = p.notebook_id
CROSS JOIN LATERAL unnest(p.words) AS w
WHERE n.status = 'published' AND p.hidden_at IS NULL
GROUP BY GROUPING SETS ((n.department_code, w.lexeme), (w.lexeme))
HAVING grouping(n.department_code) = 1 OR n.department_code IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX word_page_counts_scope_word_idx ON word_page_counts (scope, word);--> statement-breakpoint
CREATE INDEX word_page_counts_scope_search_word_idx ON word_page_counts (scope, search_word text_pattern_ops);--> statement-breakpoint
DROP MATERIALIZED VIEW place_page_counts;--> statement-breakpoint
CREATE MATERIALIZED VIEW place_page_counts AS
SELECT n.department_code AS place, count(*)::integer AS page_count
FROM pages p
JOIN notebooks n ON n.id = p.notebook_id
WHERE n.status = 'published' AND p.hidden_at IS NULL AND n.department_code IS NOT NULL
GROUP BY n.department_code
UNION ALL
SELECT coalesce(h.current_code, n.insee_code) AS place, count(*)::integer AS page_count
FROM pages p
JOIN notebooks n ON n.id = p.notebook_id
LEFT JOIN municipality_code_history h ON h.old_code = n.insee_code
WHERE n.status = 'published' AND p.hidden_at IS NULL AND n.insee_code IS NOT NULL
GROUP BY 1
UNION ALL
SELECT n.insee_code AS place, count(*)::integer AS page_count
FROM pages p
JOIN notebooks n ON n.id = p.notebook_id
JOIN municipality_code_history h ON h.old_code = n.insee_code
WHERE n.status = 'published' AND p.hidden_at IS NULL
GROUP BY n.insee_code;--> statement-breakpoint
CREATE UNIQUE INDEX place_page_counts_place_idx ON place_page_counts (place);
