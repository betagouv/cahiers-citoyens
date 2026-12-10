-- Nombre de contributions visibles du Grand Débat par lieu, pour les
-- suggestions du champ « Lieu », comme `place_page_counts` pour les pages.
-- Un département compte par `department_code` ; une commune, par ses codes
-- postaux (comme `debateIn`) ; une commune de 2019 fusionnée depuis, comme sa
-- commune actuelle. Recalculée par l'import du Grand Débat.
CREATE MATERIALIZED VIEW place_contribution_counts AS
WITH by_postal_code AS (
  SELECT postal_code, count(*)::integer AS n
  FROM debate_contributions
  WHERE hidden_at IS NULL AND postal_code IS NOT NULL
  GROUP BY postal_code
),
by_municipality AS (
  SELECT m.insee_code AS place, sum(p.n)::integer AS n
  FROM municipalities m
  CROSS JOIN unnest(m.postal_codes) AS pc(postal_code)
  JOIN by_postal_code p ON p.postal_code = pc.postal_code
  GROUP BY m.insee_code
)
SELECT department_code AS place, count(*)::integer AS contribution_count
FROM debate_contributions
WHERE hidden_at IS NULL AND department_code IS NOT NULL
GROUP BY department_code
UNION ALL
SELECT place, n FROM by_municipality
UNION ALL
(
  SELECT DISTINCT ON (h.old_code) h.old_code, m.n
  FROM municipality_code_history h
  JOIN by_municipality m ON m.place = h.current_code
  WHERE NOT EXISTS (SELECT 1 FROM municipalities c WHERE c.insee_code = h.old_code)
  ORDER BY h.old_code
);--> statement-breakpoint
CREATE UNIQUE INDEX place_contribution_counts_place_idx ON place_contribution_counts (place);
