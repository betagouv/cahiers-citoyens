# Recherche par lieu et mot-clé

Le formulaire de l'accueil (`src/app/_components/home-search-form.tsx`) a deux champs : « Lieu » (commune, code postal ou département) et « Mot-clé ». Chacun propose des suggestions pendant la frappe, avec le nombre de pages publiées. Le bouton annonce le nombre de pages qu'il va montrer : celles du lieu (« Voir les 286 pages »), puis celles du mot-clé une fois que c'est un mot entier, choisi dans la liste ou tapé exactement comme une suggestion. Un début de mot (« retr ») ne change pas le nombre ; envoyé quand même, il donne la page de résultats annoncée par le bouton : un avis « « retr » n’est pas un mot des cahiers de Charolles (71) » avec les mots qui commencent ainsi, puis les pages du lieu. `/search?place=…&q=…` liste ces pages.

## Ce que compte un nombre

Une page compte si son cahier est `published`. Le lieu filtre `notebooks` (`publishedIn`, `src/lib/page-search/published-in.ts`) :

- département : `notebooks.department_code` ;
- commune actuelle : `notebooks.insee_code` vaut le code actuel, ou un ancien code que `municipality_code_history` ramène à lui. Les cahiers portent le code INSEE de 2019.
- ancienne commune (code de 2019 disparu depuis) : `notebooks.insee_code` vaut ce seul code. « Culoz-Béon (01) » compte les pages de Culoz et de Béon, « Béon (ancienne commune) » celles de Béon seulement.

Un mot-clé se cherche sans tenir compte des accents, des majuscules ni de la forme du mot : « éducation », « education » et « EDUCATION » donnent les mêmes pages, « âgée » trouve aussi « âgées », « âgé » et « âgés ». `parseKeywordQuery` (`src/lib/page-search/keyword-query.ts`) découpe la saisie :

- chaque mot hors guillemets est un terme, et une page doit les contenir tous, dans n'importe quel ordre ;
- un passage entre guillemets droits (`"…"`), typographiques (`“…”`) ou français (`« … »`) est une expression : ses mots à la suite. Un guillemet jamais fermé fait du reste de la saisie l'expression ;
- les mots vides (`le`, `la`, `les`, `de`, `des`, `du`, `un`, `une`, `et`, `ou`, `à`, `au`, `aux`, `en` et les lettres élidées `l'`, `d'`, `qu'`…) sont retirés hors guillemets, sauf si la saisie n'a rien d'autre.

`keywordTsQuery` (`keyword-ts-query.ts`) en fait `plainto_tsquery('french_folded', mot) && phraseto_tsquery('french_folded', expression) && …`, confrontée à `pages.search` et `debate_contributions.search`, deux `tsvector` de la configuration `french_folded` : celle du français où `unaccent` passe avant `french_stem` (migration `0017_tolerant-keyword-search.sql`). Les mots vides sont retirés en TypeScript : la liste de Postgres ne contient pas « les ». La suggestion « retraite — 7 pages », le bouton et la liste de résultats donnent le même nombre, celui de la racine.

La saisie d'une suggestion ignore aussi les accents et les majuscules : « retr » propose « retraite » et « rétrocession ». `fold_accents` (SQL) et `foldAccents` (TypeScript) replient les mots de la même façon ; un test sous Postgres le vérifie (`fold-accents.postgres.test.ts`). Une suggestion est une racine, sous sa forme écrite la plus fréquente (« retraite » pour « retraites » et « retraité ») ; la racine d'un mot vient de `keyword_stem` (SQL), la même chaîne que `french_folded`.

Le surlignage, dans les pages lues, les contributions, le cahier ouvert et les lignes de l'image, marque toutes les formes écrites d'une racine du mot-clé : `matchingWords` (`matching-words.ts`) les lit dans `word_page_counts` et `debate_word_counts` par la colonne `stem`, côté serveur. Les mots vides n'y sont surlignés que s'il n'y a qu'eux.

## Correction des fautes de frappe

Une faute de frappe dans le mot-clé est corrigée avant la recherche : « educaton » donne les résultats de « éducation », sous l'avis « Résultats pour « éducation ». Rechercher exactement « educaton » ? ». Le lien ajoute `exact=1`, qui cherche la saisie telle quelle. `correctKeyword` (`src/lib/page-search/correct-keyword.ts`) corrige chaque mot à sa place dans la saisie. Une expression entre guillemets n'est jamais corrigée, un mot composé (« peut-être ») ou qui contient un chiffre non plus.

Le corpus contient lui-même les fautes (18 contributions écrivent « educaton ») : attendre une recherche sans résultat ne suffirait pas, il faut comparer les fréquences dans toute la France. Un mot est remplacé si :

- il a au moins 5 lettres ;
- un mot du corpus lui ressemble (similarité de trigrammes d'au moins 0,5), à une seule faute près : une lettre ajoutée, oubliée ou remplacée, ou deux lettres voisines inversées (`one-edit-apart.ts`) ;
- ce mot a une autre racine, sinon la recherche trouve déjà les deux (« persones » et « personnes ») ;
- ses formes proches de la saisie totalisent au moins 500 fois plus de résultats que la racine saisie, et au moins 500 si elle est absente du corpus.

La racine la plus fréquente l'emporte, sous sa forme écrite la plus fréquente.

### Pourquoi une règle aussi stricte

Le risque est de « corriger » un mot rare mais juste. Mesures du 15 décembre 2026 sur le vocabulaire des contributions, « mot juste » selon un correcteur orthographique français, tirage réparti sur toutes les fréquences. Le premier échantillon a servi à régler la règle, le second à la valider. Les fautes sont fabriquées : une lettre oubliée, doublée, remplacée ou inversée dans un mot présent dans au moins 2 000 contributions.

| Règle                                                     | Mots justes changés à tort, réglage | Validation     | Fautes bien corrigées | Fautes mal corrigées |
| --------------------------------------------------------- | ----------------------------------- | -------------- | --------------------- | -------------------- |
| Similarité 0,5, 10 fois plus fréquent                     | 423 sur 1 348 (31 %)                | 860 sur 2 713  | 676 sur 1 160         | 132                  |
| Plus une seule faute, 5 lettres, 1 000 fois plus fréquent | 10 (0,7 %)                          | 37 (1,4 %)     | 695                   | 22                   |
| **Formes proches seules, 500 fois : règle retenue**       | **11 (0,8 %)**                      | **20 (0,7 %)** | **691 (60 %)**        | **9**                |

Restent changés à tort des mots très rares dans le corpus : « coupole » en « couple », « étain » en « était », « senteurs » en « sénateurs ». L'avis et son lien servent à cela. Environ quatre fautes sur dix ne sont pas corrigées, surtout une lettre remplacée ou deux lettres inversées dans un mot court : leur similarité passe sous 0,5. « violance » (25 contributions) reste aussi tel quel, trop fréquent à côté de « violence ».

Sur un corpus réduit, sans les contributions du Grand Débat, aucun mot n'est assez fréquent et rien n'est corrigé.

### Les fautes des contributeurs ne sont pas rapprochées

Chercher « éducation » ne trouve pas les textes qui écrivent seulement « educaton » (RG-07, côté contributeur). Mesuré le 15 décembre 2026 sur les contributions du Grand Débat, avec la règle ci-dessus appliquée à l'envers (une faute est rattachée au mot qui la corrigerait) :

- le gain est d'environ 0,1 % : 149 contributions de plus sur 119 210 pour « éducation », 4 par racine en médiane ;
- 5,6 % des occurrences gagnées sont des mots justes, 8 sur 11 pour « couple » (« coupole ») ;
- le gain est plafonné par la règle : une faute doit être 500 fois plus rare que le mot. À 100 fois, 20 % des occurrences gagnées seraient des mots justes ; à 10 fois, 66 %.

Élargir la requête à l'exécution la rendrait 2,5 fois plus lente. Des variantes précalculées par mot écrit coûteraient environ 3 % de temps, mais une nouvelle vue et des changements dans les comptes, les suggestions, les listes et le surlignage. À mesurer de nouveau quand de vrais cahiers seront en ligne : leur transcription peut contenir d'autres fautes.

### Où la correction s'applique

`searchedKeyword` (`searched-keyword.ts`) donne le mot réellement cherché à la page de résultats, au titre de l'onglet, à `/api/pages/count` et à `/search/export`. Pages, contributions, comptes, surlignage et lien vers le cahier partent de lui. `q` garde toujours la saisie dans l'URL, dans le champ et dans les liens. `exact=1` suit la pagination, les étiquettes de cahiers, l'affichage, l'export et le formulaire, jusqu'à ce qu'un autre mot-clé soit saisi.

La recherche des mots proches (`similar-words.ts`) passe par l'opérateur `%` de `pg_trgm`, seul à utiliser les index. Son seuil est un réglage de connexion : `set local`, dans une transaction, évite de le laisser à la requête suivante du pool. Temps médian mesuré en local : 5 ms par mot, 12 ms au 95e centile.

## Filtres du Grand Débat

Quand la source est « Grand Débat », la recherche se restreint par thème (`?theme=`) et par format (`?format=`), une valeur chacun. `src/lib/debate-search/debate-filters.ts` associe les valeurs de l'URL à celles de la base ; des liens partagés les portent, elles ne se renomment pas. Une valeur inconnue est ignorée. Un thème ou un format suffit à lancer une recherche, sans lieu ni mot-clé.

- **Thème** : celui du formulaire, ou un de ceux que liste le compte rendu (`debate_meeting_reports.themes`). Un compte rendu sans thème ne sort d'aucun filtre par thème.
- **Format** : contribution libre (`online_contribution`) ou compte rendu de réunion locale (`local_meeting_report`). Le questionnaire rapide n'est pas proposé : aucun n'est importé.

`matchesDebateFilters` (`debate-in.ts`) est la seule condition SQL ; la liste et le compte la partagent. Les suggestions de mots gardent le nombre de toutes les contributions du lieu ; le bouton, lui, compte avec les filtres.

Thème et format n'ont pas de sens hors du Grand Débat. `parsePageSearch` les écarte d'une autre source et lève `filtersRemoved`, d'où l'avis de la page. Le formulaire et le tag de la source les laissent donc exprès dans l'URL quand on quitte le Grand Débat ; les liens de la page suivante ne les portent plus.

### Temps

Mesures `explain analyze` du 15 décembre 2026 en local, 576 812 contributions, médiane de trois passages, en millisecondes. Thème : « L'organisation de l'État et des services publics ».

| Recherche         | Compte | Compte, thème | Liste | Liste, thème |
| ----------------- | ------ | ------------- | ----- | ------------ |
| « éducation »     | 523    | 254           | 557   | 304          |
| « hôpital »       | 108    | 115           | 139   | 142          |
| « éducation », 42 | 12     | 13            | 17    | 15           |
| « hôpital », 42   | 5      | 7             | 7     | 8            |

Le filtre n'ajoute rien de sensible : pas d'index de plus. À froid, une recherche dans toute la France peut prendre environ 2 s, avec ou sans filtre.

## Mesure d'audience

Recherches, zéro résultat et filtres sont suivis dans Matomo sans texte libre : voir [search-analytics.md](search-analytics.md).

## Structures

| Objet                                                                                                    | Contenu                                                                       | Sert                                      |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------- |
| `pages.search` + `pages_search_idx` (GIN)                                                                | racines de chaque page, `french_folded`                                       | compte et liste en direct                 |
| `pages.words` + `pages_words_idx` (GIN)                                                                  | mots de chaque page, tels qu'écrits                                           | vocabulaire des suggestions, surlignage   |
| `municipalities_postal_codes_idx` (GIN)                                                                  | codes postaux                                                                 | lieu saisi en 4 ou 5 chiffres             |
| `word_page_counts` (vue matérialisée)                                                                    | `(scope, word, search_word, stem, page_count)`, `scope` = département ou `FR` | formes écrites des suggestions            |
| `word_page_counts_scope_search_word_idx`                                                                 | btree `(scope, search_word text_pattern_ops)`                                 | `search_word LIKE 'retr%'` par lieu       |
| `word_page_counts_scope_word_idx` (unique)                                                               | `(scope, word)`                                                               | `REFRESH … CONCURRENTLY`                  |
| `word_page_counts_scope_stem_idx`                                                                        | `(scope, stem)`                                                               | formes d'une racine, pour le surlignage   |
| `word_page_counts_search_word_trgm_idx`, `debate_word_counts_search_word_trgm_idx` (GIN, `scope = 'FR'`) | trigrammes des mots repliés, France entière                                   | correction des fautes de frappe           |
| `stem_page_counts` (vue matérialisée) + index unique                                                     | `(scope, stem, page_count)`, racines de `pages.search`                        | compte d'une suggestion, d'un mot seul    |
| `place_page_counts` (vue matérialisée) + index unique                                                    | pages par département, par commune actuelle et par ancien code                | suggestions de lieux, bouton sans mot-clé |
| `municipality_code_history_search_name_idx`                                                              | btree `(search_name text_pattern_ops)` des anciennes communes                 | ancien nom saisi                          |

Les suggestions de lieu lisent toutes les communes et tous les départements, y compris ceux sans page (« À venir ») : nom normalisé (`municipalities.search_name`, btree `text_pattern_ops`), code postal (GIN, recouvrement avec les 10 codes qui complètent 4 chiffres), code INSEE (clé primaire), département (`municipalities.department_code`). Les 101 départements sont lus en entier. D'abord le département dont le code ou le nom est la saisie, puis par nombre de pages, de contributions du Grand Débat, puis par population. Chaque proposition porte ses pages (`place_page_counts`) et ses contributions (`place_contribution_counts` : département par `department_code`, commune par ses codes postaux, ancienne commune comme sa commune actuelle) ; la liste n'affiche que ceux de la source choisie. Une réponse en cache d'avant ce compte en vaut 0 côté navigateur.

### Anciennes communes

Une commune de 2019 fusionnée depuis reste trouvable sous son nom de 2019 : « béon » propose « Béon · Ancienne commune · Ain (01) · aujourd’hui Culoz-Béon », puis « Béon · Commune · Yonne (89) », une autre commune. `municipality_code_history` garde le nom (`name`, libellé « avant » de son premier événement postérieur au 1er janvier 2019 dans le fichier des mouvements de l'Insee), le département (`department_code`, lu dans le code) et le nom normalisé (`search_name`). Elles se cherchent comme les communes actuelles (nom, département saisi, code INSEE à 5 chiffres) mais n'ont pas de code postal ni de population : à nombre de pages égal, elles passent après les communes actuelles. Une ancienne commune qui porte le nom de sa commune actuelle (changement de code seul, MOD 41 ou 50) n'est pas proposée, la commune actuelle l'est déjà.

Choisir une ancienne commune envoie son code de 2019 (`?place=01039`) : la suggestion, le bouton, les mots proposés et la liste comptent ses seules pages, celles que `publishedIn` retient pour ce code, et `place_page_counts` a une ligne par ancien code. Le champ affiche « Béon (01) », que la recherche sans JavaScript reconnaît. Les titres de la page de résultats disent « Béon (ancienne commune, aujourd’hui Culoz-Béon) » (`ResolvedPlace.displayName`), pour ne pas la confondre avec Béon (89).

### Pourquoi des comptes précalculés

Un mot courant apparaît dans presque toutes les pages : le compter en direct dans toute la France lit chaque page (300 ms pour 40 000 pages fictives, plusieurs secondes à quelques centaines de milliers). Une suggestion part à chaque frappe : elle doit répondre en quelques millisecondes.

- France et départements : `word_page_counts` pour les formes qui commencent par la saisie, `stem_page_counts` pour le compte de leurs racines. Un compte d'un mot seul, réduit à une seule racine, lit l'index unique de `stem_page_counts`.
- Commune : quelques cahiers, quelques dizaines de pages. Les lire directement (`unnest(pages.words)` pour les formes, `unnest(pages.search)` pour les racines) évite des millions de lignes précalculées (une par commune et par mot).
- Plusieurs termes ou une expression : compte en direct, par l'index GIN de `pages.search`.

Les contributions du Grand Débat ont les mêmes vues, `debate_word_counts` (avec `stem`) et `debate_stem_counts`, recalculées par l'import (`scripts/debate/run-import-debate.ts`). Leur nombre par mot-clé, lui, est toujours compté en direct (`countContributions`).

Taille mesurée sur 40 000 pages fictives au vocabulaire synthétique : 1,2 million de lignes, 67 Mo plus 93 Mo d'index. Le vocabulaire d'un vrai département croît moins vite (loi de Heaps) ; à surveiller quand les vraies pages arriveront.

## Rafraîchir les comptes

```sql
select refresh_search_counts();
```

À appeler après chaque transaction qui change les pages publiées : dépôt appliqué, cahier retiré ou republié (phase 6). `db:seed` l'appelle déjà, car la correspondance des anciens codes change les comptes par commune. `CONCURRENTLY` laisse les suggestions répondre pendant le calcul, qui reprend toutes les pages (≈ 20 s pour 40 000 pages en local). Entre l'application d'un dépôt et la fin du rafraîchissement, une suggestion peut annoncer l'ancien nombre ; la liste de résultats, elle, est toujours en direct.

## Routes

Toutes en `GET`, cacheables (`Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600`) : les comptes ne changent qu'après un dépôt.

- `/api/suggestions/places?q=Char` : 8 lieux au plus ;
- `/api/suggestions/words?q=retr&place=71106` : 8 mots au plus, `place` facultatif ;
- `/api/pages/count?place=71106&q=retraite` : `{ "pageCount": 7, "contributionCount": 40 }`, mot-clé corrigé sauf avec `exact=1` ; `source=debate` accepte `theme` et `format`.

Le navigateur attend 150 ms après la dernière frappe et abandonne la requête précédente (`AbortController`).

## Page de résultats

`/search` distingue deux recherches par la présence de `place` dans l'URL, même vide : le formulaire lieu et mot-clé l'envoie toujours, la barre de recherche de l'en-tête (question en langage courant, réponse rédigée par Albert) n'envoie que `q`. `place` accepte un code INSEE, un ou plusieurs codes de département séparés par des virgules (`areaHref`), ou le texte saisi sans JavaScript, interprété par la première suggestion. 20 pages par page de résultats, dans l'ordre des cahiers ; extrait surligné par `ts_headline('french_folded', …)`, qui marque toutes les formes du mot-clé.

Une page de lieu (`/search?place=25`) est indexable ; une recherche par mot-clé, par thème ou par format est en `noindex, follow`.

### Aucun résultat

Trois cas, trois messages :

- le lieu n'a aucune page publiée : « Les cahiers de ce territoire ne sont pas encore en ligne », avec la part publiée du corpus (`PUBLISHED_SHARE_PERCENT`, `src/lib/publication-progress.ts`, à mettre à jour à la main). Avec « Toutes les sources », les contributions du lieu restent montrées ;
- le lieu a des pages, mais aucune avec un mot-clé d'un seul mot : « « retr » n'est pas un mot des cahiers », et les mots qui commencent ainsi ;
- tout autre résultat vide : « Aucun résultat pour cette recherche. »

Dans les trois cas, des liens proposent d'élargir (`widerSearches`, `src/lib/page-search/wider-searches.ts`) : sans les guillemets, puis en retirant un filtre à la fois. Chaque lien porte son nombre de résultats, et ceux qui n'en donnent aucun sont retirés. Les comptes partent ensemble et arrivent après le message, sans le retarder.

### Plus de 10 000 résultats

Au-delà de 10 000 pages et contributions montrées, une ligne conseille d'affiner (`broadSearchAdvice`, `broad-search.ts`), seulement avec un mot-clé. Elle ne conseille que ce qui manque : un lieu, ou une expression entre guillemets.

### Délai et erreurs

La recherche publique a son propre groupe de connexions (`getSearchDatabase`, `src/db/client.ts`), où Postgres arrête toute requête de plus de 10 s. Les migrations, les imports et le bot gardent des connexions sans délai. 10 s laissent passer la recherche la plus lente mesurée en local (4,1 s à froid pour « plus » dans toute la France, 0,55 s ensuite).

Ce groupe s'ajoute à celui du reste du site : prévoir jusqu'à 10 connexions de plus par processus, fermées après une minute sans requête. Le délai est un paramètre d'ouverture de connexion (`statement_timeout`), que certains répartiteurs de connexions refusent.

Une erreur ou un délai dépassé affiche « La recherche n'a pas abouti » et « Réessayer », qui redemande le rendu au serveur. Les résultats seuls sont remplacés quand l'erreur vient d'eux ; si le lieu lui-même n'a pas pu être lu, `src/app/search/error.tsx` reconstruit le formulaire depuis l'URL. Dans les deux cas, l'URL et les filtres restent.
