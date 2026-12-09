# Signalement d'une page

Le bouton `Signaler` d'une page lue dans la recherche par commune ouvre une modale DSFR (`src/app/search/_components/report-dialog.tsx`, `dialog#report-<id>-<n>`) : titre `Signaler une page`, ligne `Page signalée : <libellé du cahier>, page <n>`, puis le même formulaire que la page `/report`. L'URL ne change pas. La page `/report?notebook=<id>&page=<n>` reste accessible par adresse directe et affiche le titre `Signaler une page`, la ligne `Page signalée : <Commune> (<dép.>) : cahier citoyen, page <n>` (titre du cahier comme sur sa page, `Cahier <id>` sans commune ; lien vers `/notebooks/<id>#page-<n>`) et un formulaire DSFR : trois boutons radio obligatoires sous `Que voulez-vous signaler ?`, une zone `Précisez (facultatif)` de 1000 caractères au plus, le bouton `Envoyer le signalement`. L'envoi passe par une Server Action (`src/app/report/actions.ts`, `src/lib/page-report/`) qui poste un message en texte brut dans un salon Tchap via l'API client Matrix (`src/lib/tchap.ts`), puis l'image en ligne de la page en message `m.image` (`src/lib/page-report/report-image.ts`). Le résultat s'affiche en alerte DSFR au-dessus du formulaire, dans une zone `role="status"` qui prend le focus.

## Sub-features

- `report-modal` : sur `/search?place=<code>`, cliquer `Signaler` au pied d'une page ouvre la modale (le `dialog` passe en `open`, le focus y entre) ; `Fermer` ou Échap la referme. Chaque page a sa propre modale.
- `report-form` : `/report?notebook=<id>&page=<n>` sur un cahier publié montre le formulaire ; les motifs sont `La transcription ne correspond pas à la page manuscrite`, `L’image est illisible`, `Ce contenu ne devrait pas être publié`. Pas d'encart `Page provisoire`.
- `report-help` : `/report` sans paramètres, avec une page qui n’est pas un entier ≥ 1, absente du cahier ou masquée (`pages.hidden_at`), ou un cahier inconnu ou retiré : le titre, puis un texte qui renvoie au bouton `Signaler` sous une page des résultats de recherche. Aucun formulaire.
- `report-sent` : avec les `TCHAP_*` configurées, alerte succès `Merci, votre signalement a été transmis.` ; le formulaire disparaît. Un seul message posté : l'image scannée de la page (`m.image`, `filename` `<id>-page-<n>.jpg` ou `.png`), avec en légende mise en page (HTML) `🚩 Signalement : <motif>` en gras, `Cahier <id>, page <n> · voir la page` (lien vers la page), le commentaire cité s'il y en a un (échappé), puis en italique `Pour retirer cette page du site, cliquez sur « Masquer la page » sous ce message.` Le texte brut (`body`) garde les lignes `Signalement : <motif>`, `Cahier <id>, page <n>`, l'URL, `Commentaire : …` et la même consigne. Son contenu Matrix porte aussi `"fr.gouv.cahiers-citoyens.report": {"notebook_id": "<id>", "page": <n>}`, que l'assistant relit (« Voir la source » dans Element). Le message porte la réaction `Masquer la page` du compte de service ; si elle échoue, une ligne `{"event":"report.button-failed",…}` part sur la sortie d'erreur et l'alerte reste celle du succès. Si l'image manque ou que son dépôt échoue, le signalement part seul en `m.text` avec la même légende, une ligne `{"event":"report.image-failed",…}` part sur la sortie d'erreur et l'alerte reste celle du succès.
- `report-failed` : sans `TCHAP_*`, ou Tchap en erreur, alerte `Le signalement n’a pas pu être envoyé. Réessayez plus tard.` et une ligne `{"event":"report.unsent",…}` ou `{"event":"report.failed",…}` sur la sortie d'erreur du serveur. Le formulaire reste.
- `report-busy` : un second signalement moins de 10 s après le précédent, sur le même processus : alerte `Trop de signalements en même temps. Réessayez dans un instant.`
- `report-buttons` : un compte de `TCHAP_MODERATOR_IDS` clique sur la réaction `Masquer la page` du signalement : la page est masquée aussitôt, et la réponse `Page <n> du cahier <id> masquée. Pour l’annuler, cliquez sur « Remettre en ligne » sous ce message.` arrive dans le fil avec la réaction `Remettre en ligne`, qui la remet en ligne d'un clic (réponse suivante avec `Masquer la page`). Le clic d'un autre compte est ignoré. Hors navigateur, voir README, « Assistant Tchap ».
- `report-thread-commands` : pour un signalement sans bouton, un modérateur mentionne l'assistant dans le fil avec `masque` ou `démasque` : même effet et même réponse qu'un clic. Un autre compte reçoit `Seul un modérateur peut masquer une page ou la remettre en ligne.`
- `report-invalid` : formulaire trafiqué (motif inconnu, commentaire de plus de 1000 caractères, cahier non publié) : alerte `Ce signalement est incomplet.`

## How to get to it (user POV)

- Recherche par commune (`/search?place=<code INSEE>`), bouton `Signaler` au pied d'une page : modale.
- Adresse directe `/report?notebook=<id>&page=<n>`.

## Driving it with agent-browser

Préconditions : base migrée, au moins un cahier publié (`select id from notebooks where status = 'published' limit 1`).

- **Depuis la recherche.** `notebooks-verify shot report-entry "/search?place=<code>"`, cliquer `Signaler` : l'URL ne change pas, un `dialog` `Signaler une page` s'ouvre avec le formulaire. Les alertes s'affichent dans la modale.
- **Formulaire.** `notebooks-verify shot report-form "/report?notebook=<id>&page=1"` : le `snapshot` a le `heading` `Signaler une page`, le lien `<Commune> (<dép.>) : cahier citoyen, page 1`, un `radiogroup` de trois `radio`, la zone `Précisez (facultatif)` et le bouton `Envoyer le signalement`.
- **Envoi sans Tchap (local).** Sans `TCHAP_*` dans `.env.local`, cocher un motif et envoyer : le `status` contient `Le signalement n’a pas pu être envoyé. Réessayez plus tard.`, et le log du serveur a la ligne `report.unsent` avec le signalement. C'est le comportement attendu en local.
- **Limite.** Renvoyer aussitôt : `Trop de signalements en même temps. Réessayez dans un instant.` ; après 10 s, de nouveau l'alerte précédente.
- **Envoi réel.** Avec un compte de service et un salon de test dans `TCHAP_*` : `Merci, votre signalement a été transmis.`, le formulaire disparaît, le message arrive dans le salon, suivi de l'image de la page.
- **Masquer d'un clic.** Avec l'assistant lancé (README, « Assistant Tchap ») sur ce salon : avec un compte modérateur, cliquer sur la réaction `Masquer la page` du signalement : `Page <n> du cahier <id> masquée. Pour l’annuler, …` dans le fil, avec la réaction `Remettre en ligne`, puis `/report?notebook=<id>&page=<n>` affiche l'aide. Un clic sur `Remettre en ligne` la remet en ligne. Dans le fil, `@assistant masque` fait la même chose sans bouton.
- **Aide.** `notebooks-verify shot report-help "/report"` puis `/report?notebook=inconnu&page=1` : texte d'aide, pas de `form`. De même pour une page masquée (`bun scripts/ingest-local.ts hide-page <id> <n>`, voir `notebooks.md`).

## Gotchas

- Sans `TCHAP_*`, l'alerte d'échec est normale : ne pas la prendre pour une régression.
- L'image est lue dans le stockage (S3, ou `LOCAL_BUCKET_DIR` en local) : un stockage non configuré donne `report.image-failed`, pas un échec du signalement.
- La limite de 10 s est propre au processus et consommée même quand l'envoi échoue : attendre entre deux essais.
- L'URL du message vient de l'en-tête `Origin` de la requête : derrière un proxy, vérifier qu'il est transmis.
- `agent-browser click` sur un lien ou un bouton hors de la fenêtre (le pied de la carte de lecture, `Envoyer le signalement` sous le formulaire) peut ne rien déclencher : faire `agent-browser scrollintoview @ref` avant le clic. Constaté le 2026-12-09.
