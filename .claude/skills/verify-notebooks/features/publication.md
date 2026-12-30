# Publication des cahiers

La page `/publication` (`src/app/publication/page.tsx`) suit la maquette « Communes en ligne » : un en-tête éditorial (fil d'Ariane `Accueil > Les communes qui ont mis leurs cahiers en ligne`, pictogramme `LocationFrance` en brun opéra, titre `Publication des cahiers citoyens`, date de mise à jour) aligné à gauche sur 8 colonnes, puis la liste des communes dont au moins un cahier est publié, à gauche, et la carte des départements de l'accueil, à droite. La liste lit la base sous Suspense, après `connection()` (`src/app/publication/_components/online-municipalities.tsx`) : `listOnlineMunicipalities` (`src/lib/online-municipalities.ts`, profil `minutes`) groupe les cahiers `published` par code INSEE livré et nom de commune, joint `departments` et trie par code de département puis par nom ; `listOnlineDepartments` et `countDebateByDepartment` alimentent le résumé et la carte comme sur l'accueil.

## Sub-features

- `publication-header` : en-tête opéra (`src/app/_components/editorial-header.tsx`, `column="start"`), motif de guillemets à droite. Sur 1440 px : texte à 120 px du bord, titre 40/48, date 14/24 en gris mention.
- `publication-summary` : ligne en gras `<N> cahiers en ligne dans <M> départements et les outre-mer` (`publicationSummary`, `src/lib/online-summary.ts` ; `1 cahier en ligne dans 1 département`), et à droite le lien `Télécharger la liste (CSV)` vers `/publication/communes-en-ligne.csv`. Sans cahier publié : `Aucun cahier n’est encore en ligne.`, ni lien ni tableau.
- `publication-table` : tableau DSFR bordé, légende `Communes dont les cahiers sont en ligne` (16/24), trois colonnes égales `Commune`, `Département`, `Cahiers en ligne`, lignes de 40 px. Le nom de la commune mène à `/search?place=<code INSEE>`, le département s'écrit `Doubs (25)`. Dix communes par page ; au-delà, pagination DSFR (première, précédente, numéros, suivante, dernière) sur `?page=<n>` ; une page trop grande ramène à la dernière, une valeur invalide à la première.
- `publication-csv` : `GET /publication/communes-en-ligne.csv` (`route.ts`), `text/csv; charset=utf-8`, en pièce jointe `communes-cahiers-en-ligne.csv` : BOM, séparateur `;`, colonnes `Commune;Code INSEE;Département;Code département;Cahiers en ligne`, toutes les communes dans l'ordre du tableau. 503 si la base ne répond pas.
- `publication-map` : la carte et la légende de l'accueil (voir `home-map` et `home-map-legend` dans `home.md`), collées en haut de leur colonne au défilement (`sticky`). Dès 992 px, colonne de 440 px qui déborde du conteneur dans la marge droite (80 px à 1440 px). Sur mobile, sous le tableau.
- `publication-unavailable` : base injoignable, `La liste des communes en ligne est momentanément indisponible.` et la carte vide ; l'en-tête reste.

## How to get to it (user POV)

- Cliquer `Publication des cahiers` dans la navigation, le lien `Voir l’état de publication de tous les départements` de l'accueil, la tuile `Publication des cahiers`, ou le plan du site.

## Driving it with agent-browser

Préconditions : base migrée avec le référentiel et des faux cahiers publiés (voir `notebooks.md`). Source à confronter : `select municipality_name, insee_code, department_code, count(*) from notebooks where status = 'published' group by 1, 2, 3 order by 3, 1`.

- **Ouverture.** `agent-browser open "$NOTEBOOKS_BASE_URL/publication"`, `wait --load networkidle`, `wait 2500`, `snapshot` : titre de niveau 1 `Publication des cahiers citoyens`, `table "Communes dont les cahiers sont en ligne"`, lignes comme dans la requête source.
- **Lien d'une commune.** Clic sur la ref de `link "Vervins"` : l'URL devient `/search?place=02789`, titre `Votre recherche : Vervins (02140)`.
- **CSV.** `curl -s -D - "$NOTEBOOKS_BASE_URL/publication/communes-en-ligne.csv"` : en-têtes ci-dessus, une ligne par commune.
- **Pagination.** Les faux cahiers donnent moins de dix communes : pas de pagination. Pour l'exercer, publier plus de dix communes, puis `?page=2` et `?page=99` (dernière page).
- **Preuve.** `NOTEBOOKS_SHOT_WIDTH=1440 notebooks-verify shot publication-1440 /publication`, puis `NOTEBOOKS_SHOT_WIDTH=375 notebooks-verify shot publication-375 /publication`.

## Gotchas

- Le résumé compte les départements (`listOnlineDepartments`), le tableau les communes avec un code INSEE et un nom : un cahier sans commune compte dans le résumé mais n'a pas de ligne.
- Les faux cahiers publient Ajaccio (2A) alors que la carte hachure la Corse-du-Sud comme absente du fonds : les couleurs viennent de `MISSING_DEPARTMENT_CODES`, pas de la base.
- En dev, l'indicateur `Issues` de Next signale une différence d'hydratation du fil d'Ariane et du tableau : le JavaScript du DSFR ajoute ses attributs `data-fr-js-*` avant React. `/notebooks` affiche le même message.
