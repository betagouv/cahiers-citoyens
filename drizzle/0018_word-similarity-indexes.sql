-- Correction des fautes de frappe du mot-clé
-- (docs/search-by-place-and-keyword.md) : les mots proches d'une saisie se
-- cherchent par trigrammes (`search_word % 'educaton'`). Sans index, chaque
-- mot relit tout le vocabulaire ; seule la portée France entière sert.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX "word_page_counts_search_word_trgm_idx" ON "word_page_counts" USING gin ("search_word" gin_trgm_ops) WHERE "scope" = 'FR';--> statement-breakpoint
CREATE INDEX "debate_word_counts_search_word_trgm_idx" ON "debate_word_counts" USING gin ("search_word" gin_trgm_ops) WHERE "scope" = 'FR';
