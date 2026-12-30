# Comprendre les cahiers

La rubrique `Comprendre les cahiers` est un menu déroulant de la navigation principale vers trois pages. `L’aventure des cahiers citoyens` (`/understanding/story`) est une page éditoriale : en-tête sur fond opéra 950 avec motif de guillemets, fil d'Ariane `Accueil > Comprendre les cahiers > L’aventure des cahiers citoyens`, pictogramme `Catalog` (mineure opéra), titre, date de mise à jour, puis quatre sections dans la colonne centrée (8 colonnes, décalage de 2), le schéma des acteurs (quatre tuiles DSFR non cliquables), deux boutons, le partage et `Haut de page`. Les deux autres pages (`/understanding/transcription`, `/understanding/masked-passages`) et `/understanding`, cible du fil d'Ariane et de la tuile de l'accueil, sont provisoires. Code : `src/app/understanding/`, `src/app/_components/editorial-header.tsx`, `page-share.tsx`.

## Sub-features

- `understanding-menu` : le bouton `Comprendre les cahiers` déplie les trois pages, listées dans `src/app/understanding/understanding-pages.ts` (aussi au plan du site).
- `understanding-header` : en-tête éditorial. Motif : deux SVG (`public/images/editorial-backdrop-*.svg`) inclinés de 20° dans un cadre de 1 440 × 600 px centré, atténué en thème sombre comme celui de l'accueil.
- `understanding-actors` : `Une coopération entre acteurs complémentaires` puis quatre tuiles (`Collectifs citoyens`, `DITSP`, `Parlementaires, CESE et maire engagé`, `Campus Condorcet et services d’archives`), deux par ligne dès 768 px, pictogramme de 40 px (tuile DSFR `small`), filet bleu sous la tuile comme sur une tuile cliquable.
- `understanding-actions` : `Participer à la relecture des Cahiers citoyens` (primaire, vers `/understanding/transcription` en attendant une vraie destination) et `En savoir plus sur le projet` (secondaire, vers `/publication`).
- `understanding-share` : bloc DSFR `Partager la page` (Facebook, X, LinkedIn, courriel, copier). Rendus côté serveur, les liens sont désactivés ; une fois dans le navigateur, ils portent l'adresse de la page. `Haut de page` vise `#top`.

## How to get to it (user POV)

- Menu `Comprendre les cahiers` > `L’aventure des cahiers citoyens`, ou `/understanding/story` directement.

## Driving it with agent-browser

Préconditions : serveur lancé, aucune donnée.

- `agent-browser open "$NOTEBOOKS_BASE_URL/understanding/story"`, `wait --load networkidle`, `snapshot` : `heading "L’aventure des cahiers citoyens" [level=1]`, quatre `heading [level=2]`, `heading "Cahiers citoyens" [level=3]`, quatre `heading [level=4]`, `navigation "vous êtes ici :"` avec le lien `Comprendre les cahiers`.
- Menu : sur `/`, `find role button click --name "Comprendre les cahiers"`, puis `find role link click --name "L’aventure des cahiers citoyens"` ; `get url` finit par `/understanding/story`.
- Partage : `agent-browser eval 'document.querySelector(".fr-share a.fr-btn--facebook").href'` contient `sharer.php?u=http`.
- Preuve : `NOTEBOOKS_SHOT_WIDTH=1440 notebooks-verify shot understanding-story /understanding/story`, puis `NOTEBOOKS_SHOT_WIDTH=375` pour le mobile.

## Gotchas

- Le motif de l'en-tête est positionné en pixels dans un cadre de 1 440 px centré, comme la maquette : sur un écran étroit, seule sa partie gauche apparaît, c'est voulu.
- La destination des deux boutons n'est pas fixée par la maquette : à remplacer quand la relecture et la page projet existeront.
