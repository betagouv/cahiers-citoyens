# Gabarit DSFR

Chaque page publique porte le gabarit de l'État : liens d'évitement, en-tête avec le bloc-marque « République Française », le nom du service « Cahiers citoyens », sa description « Consulter les cahiers du Grand Débat national », l'accès rapide « Paramètres d'affichage » et la navigation principale, contenu dans `<main id="content">`, pied de page DSFR. Sous `/admin`, l'en-tête change (badge `Administration`, `Retour au site`, aucune navigation, voir `admin.md`) ; le pied de page reste. Le gabarit vit dans `src/app/layout.tsx`, l'en-tête dans `src/app/_components/site-header.tsx` (`admin-header.tsx` sous `/admin`, description dans `service-tagline.ts`), l'intégration DSFR dans `src/dsfr-bootstrap/`.

## Sub-features

- `layout-header` affiche le bloc-marque, le nom du service, qui ramène à `/`, et sa description.
- `layout-display` : le bouton `Paramètres d'affichage` (en-tête et pied de page) ouvre la modale de thème DSFR ; clair, sombre ou système s'appliquent sans rechargement. Il faut `<StartDsfrOnHydration />` dans `src/app/layout.tsx` pour que le JavaScript du DSFR démarre.
- `layout-nav` : navigation principale DSFR avec `Accueil` (`/`), le menu déroulant `Comprendre les cahiers` (ses trois pages, voir `understanding.md`), `Publication des cahiers` (`/publication`) et `Questions fréquentes` (`/faq`). `/understanding`, `/publication` et `/faq` sont provisoires : un titre, l'encart `Page provisoire` et quelques sections au texte fictif (`src/app/_components/placeholder-page.tsx`). Le lien de la page courante porte `aria-current="page"` : `Accueil` sur `/`, la rubrique sur sa page, la page du menu déroulant sous `/understanding/<page>` (le bouton `Comprendre les cahiers` porte alors `aria-current="true"`), aucun sur `/understanding` (hors menu), `/search`, `/notebooks` (toujours en ligne, hors navigation) ni sur la page 404 (`src/app/_components/header-navigation.tsx`).
- `layout-footer` affiche le pied de page DSFR : description du site (DITP, DINUM, Campus Condorcet), liens institutionnels, puis, dans l'ordre de la maquette, `Accessibilité : non conforme` (`/accessibility`), `Mentions légales` (`/legal-notice`), `Données personnelles` (`/personal-data`), `Plan du site` (`/site-map`), `Paramètres d'affichage`, et la licence. Ces pages sont provisoires, comme celles de la navigation, sauf le plan du site, qui liste les vraies pages.
- `layout-skip-links` propose « Accéder au contenu » et « Accéder au pied de page ».
- `layout-title` : modèle `%s | Cahiers citoyens` (`src/app/layout.tsx`). `Cahiers citoyens` seul sur `/`, `Questions fréquentes | Cahiers citoyens` sur `/faq`, `Page introuvable | Cahiers citoyens` sur une adresse inconnue.
- `layout-analytics` : mesure d'audience Matomo, sans cookie, chargée par `src/instrumentation-client.ts` si `NEXT_PUBLIC_MATOMO_URL` et `NEXT_PUBLIC_MATOMO_SITE_ID` étaient posées au build. Elle compte la page d'arrivée, chaque navigation côté client (titre de la page d'arrivée, provenance) et le retour arrière ; une ancre de la même page ne compte pas. Adresse, titre et provenance sont nettoyés : seuls `place`, `source`, `exact=1`, `per_page` et `page` restent (`src/lib/audience/public-address.ts`), donc jamais `q`, `in`, `out`, `result` ni un lieu en texte libre, et l'origine seule d'un autre site. La logique vit dans `src/lib/matomo.ts` et `src/lib/audience/`, les événements dans `docs/search-analytics.md` ; pour les recherches, voir `search-analytics` dans `search.md`.

## How to get to it (user POV)

- Ouvrir n'importe quelle page : `/`, `/understanding`, `/publication`, `/faq`, `/report`, `/accessibility`, `/legal-notice`, `/personal-data`, `/site-map`, `/search`, `/notebooks`, `/notebooks/<id>`.
- Les liens d'évitement apparaissent à la première tabulation.

## Driving it with agent-browser

Préconditions : serveur lancé, aucune.

- **En-tête.** `agent-browser open "$NOTEBOOKS_BASE_URL/"`, `wait --load networkidle`, `snapshot`. Le `banner` contient `RÉPUBLIQUE` / `FRANÇAISE`, le lien `Cahiers citoyens`, `Consulter les cahiers du Grand Débat national` et le bouton `Paramètres d'affichage`.
- **Thème.** `agent-browser find role button click --name "Paramètres d'affichage"`, `find label "Thème sombre" click` : `agent-browser eval 'document.documentElement.getAttribute("data-fr-theme")'` renvoie `"dark"`. Revenir avec `Thème clair`.
- **Navigation.** La `navigation "Menu principal"` contient `Accueil`, le bouton `Comprendre les cahiers` (il déplie `L’aventure des cahiers citoyens`, `Comment les cahiers sont transcrits`, `Pourquoi des passages sont masqués`), `Publication des cahiers`, `Questions fréquentes`. `agent-browser eval 'document.querySelector("#fr-header-main-navigation [aria-current=page]")?.textContent'` renvoie `"Accueil"` sur `/`, `"Questions fréquentes"` sur `/faq`, `"L’aventure des cahiers citoyens"` sur `/understanding/story`, `null` sur `/search`, `/notebooks` et une adresse inconnue. Sous 992 px de large, les liens passent dans le menu ouvert par le bouton `Menu` (classe `fr-modal--opened` sur `#header-menu-modal-fr-header`).
- **Pied de page.** Dans le `snapshot`, le `contentinfo` contient la description `Ce site donne accès aux cahiers citoyens…`, les liens `info.gouv.fr`, `service-public.gouv.fr`, `legifrance.gouv.fr`, `data.gouv.fr`, les liens `Accessibilité : non conforme`, `Mentions légales`, `Données personnelles`, `Plan du site`, le bouton `Paramètres d'affichage` et le lien `licence etalab-2.0`.
- **Évitement.** La `navigation "Accès rapide"` contient `Accéder au contenu` et `Accéder au pied de page`. Leurs cibles existent : `agent-browser eval 'Boolean(document.getElementById("content") && document.getElementById("footer"))'` renvoie `true`.
- **Titre.** `agent-browser get title` renvoie `Cahiers citoyens` sur `/`, `Questions fréquentes | Cahiers citoyens` sur `/faq`, `Page introuvable | Cahiers citoyens` sur `/nope`.
- **Preuve.** `notebooks-verify shot layout`.
- **Mesure d'audience.** Ne jamais viser le vrai Matomo depuis un poste local : ses chiffres sont ceux de la production. Servir une copie du `matomo.js` public du projet Matomo depuis un faux serveur local qui journalise les appels à `matomo.php` (paramètres `url`, `action_name`, `urlref`, en GET ou en POST), puis `launch --prod` avec `NEXT_PUBLIC_MATOMO_URL=http://127.0.0.1:<port>/` et `NEXT_PUBLIC_MATOMO_SITE_ID` exportées. Ouvrir `/`, cliquer `Questions fréquentes`, un département, un cahier, une ancre `#page-<n>`, puis `agent-browser back`. Le journal reçoit une ligne par page, avec le titre de la page d'arrivée (y compris `<commune> : cahier citoyen | Cahiers citoyens`, titre qui arrive en flux ; `Recherche par lieu` pour un département) et la page précédente en `urlref` ; rien pour l'ancre. `agent-browser eval 'document.cookie'` renvoie `""`.

## Gotchas

- Une fois chargé, `matomo.js` remplace `window._paq` par son propre objet : un envoi fait sur la file gardée en variable n'arrive jamais. `src/instrumentation-client.ts` relit `window._paq` à chaque envoi. Constaté le 2026-12-10.
- Au retour arrière, l'adresse a déjà changé quand `onRouterTransitionStart` part : la provenance est la dernière page comptée, pas `location.href`. Constaté le 2026-12-10.
- Les variables `NEXT_PUBLIC_MATOMO_*` sont figées au build : un `launch` qui réutilise un build fait sans elles ne charge pas Matomo.
- `Accessibilité : non conforme` est voulu : aucun audit RGAA n'a été fait. Le passer à `partially compliant` ou `fully compliant` demande un audit, pas un changement de code.
- La modale « Paramètres d'affichage » du DSFR est dans le DOM avec un `h1` caché : elle ne compte pas comme titre de page.
- Le thème par défaut est clair (`src/dsfr-bootstrap/defaultColorScheme.ts`) : un `set media dark` ne change rien, c'est attendu. Le choix fait dans la modale est gardé dans `localStorage` (`scheme`) : repartir d'une session neuve pour une capture en thème clair.
- Sans `<StartDsfrOnHydration />`, le DSFR ne démarre pas : les boutons `Paramètres d'affichage` et `Menu` ne font rien, sans erreur dans la console. Constaté et corrigé le 2026-11-25.
