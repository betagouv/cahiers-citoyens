# Recherche

`/search` sert deux recherches. Avec `place` dans l'URL, même vide (formulaire de l'accueil, étiquettes et carte des départements), c'est la recherche par lieu et mot-clé : le formulaire prérempli, puis la liste des pages publiées (`src/app/search/_components/page-search-section.tsx`, `src/lib/page-search/`). Sinon, `/search?q=<question>` affiche une barre de recherche DSFR, puis une réponse rédigée en français avec des renvois `[1]` à `[5]`, puis les cinq passages sources sous forme de cartes qui mènent chacune à son cahier. La recherche combine plein texte et vecteurs (fusion RRF), reclasse les passages et rédige la réponse via l'API Albert (`src/lib/search/`). Les résultats arrivent en flux : la page affiche d'abord `Recherche des passages et rédaction de la réponse…`.

## Sub-features

- `search-pages-banner` : toute recherche par lieu s'ouvre sur un bandeau brun au motif de guillemets : fil d'Ariane (`Accueil › Aisne (02) › Vervins` pour une commune, le département lu sur ses cahiers ; `Accueil › Doubs (25)` ; `Accueil › Rechercher` sans lieu), puis le formulaire dans un encadré blanc. Le titre des résultats est le `h1` de la page ; sans recherche lancée, `h1` `Rechercher dans les cahiers`. La recherche par question garde son fil d'Ariane et son `h1`, sans bandeau.
- `search-pages-municipality` : une commune (`/search?place=02789`) se lit une page par écran. `h1` `9 pages à Vervins (02)` ; tags-liens `Tous les cahiers`, `Cahier 1 (6 pages)`, `Cahier 2 (3 pages)` (dès deux cahiers ; numérotés par identifiant, sans renumérotation avec un mot-clé ; le tag affiché porte `aria-current="true"`) ; boutons `Partager` (feuille de partage du système, sinon copie du lien annoncée dans une zone `status`) et `Exporter` sur la ligne du titre ; à droite des tags, le contrôle segmenté `Affichage des pages` (légende masquée) : `Une page par écran` ou `Pages à la suite` (`?display=continuous`, dix pages par écran, gardé par les tags et la pagination, non indexable) ; l'avis `Vous lisez la transcription des pages manuscrites.` ; une carte par page avec le texte entier de la page (mot-clé en `<mark>`, passages masqués comme `[Nom 1]` en gris mention), puis en bas de la colonne de texte l'avis brun `Transcription de la page manuscrite. Certains passages sont masqués.` précédé d'une icône information (bouton `Pourquoi ?` qui ouvre la modale DSFR `Pourquoi certains passages sont masqués ?`, dont le bouton `Signalez-la` bascule sur la modale de signalement de la même page ; avis absent sur une page sans texte), sa vignette numérisée et `Voir l’original`, et le pied `Cahier 1 › Page 1` (lien vers `/notebooks/<id>?q=<mot>#page-<n>`) avec, à droite, le bouton `Signaler` (nom accessible `Signaler la page <n> du Cahier <k>`) qui ouvre la modale de signalement (voir `report.md`) ; puis la pagination DSFR de page en page (premières/dernières). `?notebook=<id>` filtre sur un cahier (identifiant étranger à la commune : ignoré) et rend la page non indexable. `?page=` au-delà : `Cette page de résultats n’existe pas.`
- `search-export` : `/search/export?place=<code INSEE>[&q=][&notebook=]` répond `200`, `text/plain; charset=utf-8`, `Content-Disposition: attachment; filename="cahiers-citoyens-<code>.txt"`, `no-store` : en-tête, puis chaque page sous `Cahier <n>, page <p> (<id>)`. `400` pour autre chose qu'un code de commune, `404` pour une commune inconnue.
- `search-pages` : `/search?place=71106&q=retraite` — titre d'onglet `« retraite » à Charolles (71) | Cahiers citoyens`, formulaire prérempli (`Charolles (71)`, `retraite`), titre `7 pages à Charolles (71) contiennent « retraite »` (niveau 2), puis une liste de liens `Charolles (71), page 12` vers `/notebooks/<id>?q=retraite#page-12` (`/notebooks/<id>#page-12` sans mot-clé), `Cahier <id>`, extrait avec le mot en `<mark>` gras, texte à la couleur du thème (lisible en sombre). 20 par page, pagination DSFR (`Page 2 sur 3`, liens qui gardent `place` et `q`).
- `search-pages-place` : `/search?place=25` (ou `971,972,973,974,976`) — toutes les pages du lieu, extrait = début de page, indexable (pas de `noindex`). Avec un mot-clé, `<meta name="robots" content="noindex, follow">`.
- `search-pages-former` : `/search?place=01039` (code de 2019 de Béon, fusionnée dans Culoz-Béon) — titre d'onglet `Cahiers de Béon (ancienne commune, aujourd’hui Culoz-Béon) | Cahiers citoyens`, champ `Béon (01)`, titre `<n> pages à Béon (ancienne commune, aujourd’hui Culoz-Béon)` : les seules pages des cahiers qui portent `01039`. `/search?place=01138` (Culoz-Béon) compte celles de Culoz et de Béon.
- `search-pages-form-reset` : d'une recherche à l'autre (bouton du formulaire, tag, lien de pagination vers un autre lieu ou mot-clé, retour arrière), les champs `Lieu` et `Mot-clé` reprennent les valeurs de la nouvelle URL, jamais celles de la visite précédente. Next garde la page en mémoire ; le formulaire porte une clé `<place>|<mot-clé>` qui le recrée à chaque recherche.
- `search-pages-nojs` : `/search?place=Charolles&q=retraite` — le texte libre est interprété par la première suggestion de lieu ; l'ancien nom d'une commune fusionnée aussi (`?place=beon`, `?place=Béon%20(01)` mènent à l'ancienne commune, `?place=Béon%20(89)` à la commune de l'Yonne) ; un texte sans correspondance affiche `Aucun lieu ne correspond à « … »`.
- `search-pages-empty` : `Aucune page publiée à Charolles (71) pour l’instant` ou `… ne contient « … »`, avec un lien vers `/publication`. Un mot-clé sans page, souvent un début de mot (`/search?place=71106&q=retr`), affiche ce qu'annonçait le bouton : un titre `« retr » n’est pas un mot des cahiers de Charolles (71)` (niveau 2), la liste `Mots des cahiers publiés qui commencent par « retr » :` (liens `retraite (7 pages)` vers `?q=retraite`), puis `Les 21 pages de Charolles (71)` (niveau 2), les pages du lieu sans surlignage, paginées. Sans lieu : l'avis et les mots seulement. Sans page du lieu ni mot proposé : l'état vide ; au-delà de la dernière page, `Cette page de résultats n’existe pas.`

- `search-answer` : bloc `Réponse` avec renvois cliquables vers `#source-<n>`, et la mention du modèle qui l'a rédigée.
- `search-sources` : cartes `[n] Cahier <id>, page <p>` avec un extrait de 600 caractères au plus, lien vers `/notebooks/<id>#page-<p>` (vers `/notebooks/<id>` pour un passage sans page). Seuls les passages de cahiers publiés sortent : la requête joint `notebooks` sur `status = 'published'`, et `pages` pour écarter le passage d'une page masquée.
- `search-empty` : sans question, un texte d'explication et trois exemples cliquables.
- `search-no-results` : question hors sujet, `Aucun passage des cahiers ne répond à « … »`.
- `search-page-hidden` : une page masquée (`pages.hidden_at`) sort des deux recherches comme une page d'un cahier retiré : liste, lecteur de commune, export, comptes (bouton, titre, tags), suggestions de mots, sources. Les pages voisines gardent leur numéro.
- `search-degraded` : Albert injoignable, encadré d'information, alerte `momentanément indisponible` et sources issues du plein texte seul ; la page répond 200.

## How to get to it (user POV)

- Formulaire `Lieu` / `Mot-clé` de l'accueil, étiquette d'un département, clic sur la carte.

- Barre de recherche de l'accueil, ou lien `Rechercher` de l'en-tête.
- Un exemple de la page vide.

## Driving it with agent-browser

Recherche par lieu et mot-clé — préconditions : base migrée, `db:seed`, pages fictives publiées, `select refresh_search_counts()`. Aucune clé Albert.

- **Liste.** `notebooks-verify shot search-pages "/search?place=71106&q=retraite"` : le `snapshot` a le `heading` de niveau 2 `<n> pages à Charolles (71) contiennent « retraite »`, puis des `heading` de niveau 3 `Charolles (71), page <n>`. Confronter `<n>` à `select count(*) from pages p join notebooks n on n.id = p.notebook_id where n.status = 'published' and n.insee_code = '71106' and p.words @@ plainto_tsquery('simple', 'retraite')`.
- **Commune, une page par écran.** Trouver une commune à deux cahiers : `select insee_code, count(*) from notebooks where status = 'published' group by 1 having count(*) > 1`. `notebooks-verify shot commune-reader "/search?place=<code>"`, puis `...&notebook=<id>&page=2` : le tag du cahier passe en bleu plein avec sa coche, la pagination ne compte que ses pages. Confronter les nombres des tags à `select notebook_id, count(*) from pages where notebook_id in (…) group by 1`. `NOTEBOOKS_SHOT_WIDTH=375` : carte empilée, vignette sous le texte. Cliquer `Pages à la suite` : l'URL prend `display=continuous`, le `snapshot` a un `heading` de niveau 2 `Cahier <k>, page <n>` par page (dix au plus) et `<meta name="robots" content="noindex, follow">`.
- **Partager.** `agent-browser eval` qui retire `navigator.share`, remplace `navigator.clipboard.writeText`, clique `Partager` puis lit les `[role=status]` : `Lien copié dans le presse-papiers.`
- **Exporter.** `curl -s -D - "$NOTEBOOKS_BASE_URL/search/export?place=<code>&notebook=<id>"` : en-têtes ci-dessus, autant de `Cahier <n>, page` que de pages du cahier.
- **Ancienne commune.** Avec le cahier de Béon décrit dans `home.md` : `notebooks-verify shot search-pages-former "/search?place=01039"`, puis `curl -s "$NOTEBOOKS_BASE_URL/search?place=beon" | grep -o '<title>[^<]*\|<h2[^>]*>[^<]*'` : même titre, même nombre.
- **Formulaire repris de l'URL.** Ouvrir `/search?place=71106&q=retraite`, puis lancer depuis le formulaire une recherche sur un autre lieu, puis `agent-browser back` : à chaque étape, le `snapshot` montre dans `Lieu` et `Mot-clé` les valeurs de l'URL affichée.
- **Sans JavaScript.** `curl -s "$NOTEBOOKS_BASE_URL/search?place=Charolles&q=retraite" | grep -o '<h2[^>]*>[^<]*'` : la liste est dans le HTML.
- **Lien vers la page.** Clic sur un titre `Charolles (71), page <n>` : l'URL devient `/notebooks/<id>?q=<mot>#page-<n>`, la section `Page <n>` est en haut de l'écran et le mot y est surligné (voir `notebook-keyword-highlight` dans `notebooks.md`).
- **Retrait.** Après `bun scripts/ingest-local.ts withdraw <id> --reason other`, aucune page du cahier ne sort de `/search?place=<code INSEE>` (après `refresh_search_counts()`, que le retrait lance) ni de la recherche par question.
- **Page masquée.** Après `bun scripts/ingest-local.ts hide-page <id> <n>` : `/search?place=<code INSEE>` compte une page de moins (bouton de l'accueil, titre, tag du cahier), la page n'est plus dans la liste ni dans l'export, un mot qui n'apparaît que sur elle ne sort plus en suggestion, et la recherche par question ne la cite plus. `show-page` rétablit les nombres.
- **Mobile.** `NOTEBOOKS_SHOT_WIDTH=375 notebooks-verify shot search-pages-mobile "/search?place=25&page=2"` : champs empilés, pas de défilement horizontal.

Question en langage courant :

Préconditions : base chargée **et vectorisée** (`scripts/embed.ts`), `ALBERT_API_KEY` dans `.env.local`.

- **Réponse.** `notebooks-verify shot search-medecin "/search?q=Il%20n%27y%20a%20plus%20de%20m%C3%A9decin%20au%20village"` (le `wait 2500` de `shot` laisse le temps à la réponse, ≈ 2 s). Le `snapshot` contient le titre `Réponse`, au moins un lien `[1]`, le titre `Sources` et des titres `[1] Cahier CC_…, page <p>`. Lire les extraits : ils doivent parler de médecins.
- **Question vide.** `notebooks-verify shot search-empty "/search?q="` : `Par exemple :` et trois liens.
- **Hors sujet.** `/search?q=recette%20de%20la%20tarte%20aux%20pommes` : `Aucun passage des cahiers ne répond`.
- **Albert indisponible.** Lancer un serveur avec `ALBERT_BASE_URL=http://127.0.0.1:9/v1` (port fermé), par exemple le build standalone : `PORT=<port> ALBERT_BASE_URL=http://127.0.0.1:9/v1 node .next/standalone/server.js`. La question du médecin répond 200, avec `La recherche par le sens est momentanément indisponible` et des sources. Trois essais par appel : compter quelques secondes.

## Gotchas

- Le tag sélectionné du filtre est un lien : sans `background-size`/`background-position` dans `globals.css`, le dégradé du DSFR prend la taille du soulignement des liens et le tag paraît vide (texte blanc sur blanc). Constaté le 2026-12-07.
- `next dev` refuse un second serveur dans le même dossier : si une autre session tient le port 3000, vérifier en `--prod` sur un autre `NOTEBOOKS_PORT`.

- `/search?q=…` sans `place` reste la recherche par question (Albert) ; `/search?place=&q=…` est la recherche par mot-clé dans toute la France. Ne pas conclure à une régression en comparant les deux.
- Un mot-clé se cherche tel qu'écrit : « retraite » ne trouve pas « retraites ». C'est voulu, pour que le nombre suggéré soit celui de la liste.

- Sans embeddings en base, la recherche vectorielle ne renvoie rien et seule la branche plein texte compte : lancer `scripts/embed.ts` après une ingestion sans `ALBERT_API_KEY`.
- La réponse est générée : son texte change d'un appel à l'autre. Vérifier la structure (renvois valides, sources pertinentes), pas une phrase exacte.
- `.env.local` est lu par `next dev` **et** `next build` : le standalone n'en hérite pas, il faut lui passer les variables.
