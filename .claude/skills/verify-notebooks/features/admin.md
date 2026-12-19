# Administration

La page `/admin` (`src/app/admin/`, `src/lib/admin/`) reprend sur le site ce que fait l'assistant Tchap, pour suivre les dépôts et trancher les signalements même quand Tchap ne répond pas. Elle n'a pas de connexion : elle est ouverte à quiconque connaît l'adresse. La page n'est pas indexée (`robots: noindex, nofollow`) et ne figure ni dans la navigation ni dans le plan du site. De haut en bas : titre `Administration`, six chiffres (`Cahiers en ligne`, `Cahiers retirés`, `Pages en ligne`, `Pages masquées`, `Signalements à traiter`, `Signalements traités`), le graphique `Publications des 30 derniers jours`, le tableau `Derniers dépôts`, puis la section `Signalements`.

## Sub-features

- `admin-overview` : les six chiffres. Cahiers et pages ne comptent que les cahiers publiés ; une page masquée (`pages.hidden_at`) compte dans `Pages masquées`, pas dans `Pages en ligne`.
- `admin-chart` : barres empilées par jour (heure de Paris) des versions publiées (`notebook_versions`) : `Nouveaux cahiers` (version 1) en bleu France, `Cahiers remplacés` en bleu clair. Une barre par jour, jours vides compris, date `jj/mm` tous les 7 jours, infobulle `jj/mm : <n> nouveaux cahiers, <n> cahiers remplacés`. Le résumé `<n> cahiers publiés sur 30 jours, au plus <n> cahiers par jour.` sert de nom accessible à l'image et s'affiche en légende.
- `admin-deliveries` : les 20 derniers dépôts (`deliveries`), le plus récent d'abord : nom, date de réception (heure de Paris), badge de statut (`Reçu`, `En vérification`, `En publication`, `Publié`, `Refusé`, `En échec`), nombres de cahiers nouveaux, remplacés et inchangés, nombre d'erreurs. Sans dépôt : `Aucun dépôt reçu.`
- `admin-reports` : deux vues, `À traiter` (`?vue=open`, par défaut, du plus récent au plus ancien) et `Historique` (`?vue=handled`, dernière décision d'abord), 100 signalements au plus. Chaque ligne : miniature de l'image de la page, même masquée, qui ouvre l'image en grand dans un nouvel onglet (`/admin/pages/<id>/<n>`, sans cache ; aucune pour une page disparue), lien vers la page (`<Commune> (<dép.>), page <n>` ou `Cahier <id>, page <n>`), motif et commentaire cité, date, décision (`À traiter`, ou `Page masquée par <qui> le <date>` / `Laissée en ligne par …` ; `<qui>` est l'identifiant Matrix du modérateur, ou `page admin`). Sans signalement : `Aucun signalement.`
- `admin-moderate` : les mêmes décisions que les boutons de l'assistant. Un signalement à traiter a `Masquer la page` et `Laisser en ligne` ; dans l'historique, `Remettre en ligne` si la page est masquée, `Masquer la page` sinon ; une page disparue (cahier retiré, page absente de la version en ligne) affiche `Page absente du site`, sans bouton. Masquer règle aussi les autres signalements ouverts de la même page (`setReportStatus`). `reports.handled_by` vaut `page-admin`. Le résultat s'annonce au-dessus du tableau, dans une zone `role="status"` qui prend le focus : `La page <n> du cahier <id> est masquée.`, `… est de nouveau en ligne.`, `Signalement traité : la page <n> du cahier <id> reste en ligne.`, `… était déjà masquée.` / `… était déjà en ligne.`, `… n’est plus en ligne : le signalement reste à traiter.`, `Ce signalement n’existe plus.` ; en cas d'erreur de la base, `La page n’a pas pu être modifiée. Réessayez dans un moment.` et une ligne `{"event":"admin.moderation-failed",…}` sur la sortie d'erreur. La page se rafraîchit (`refresh()`) : la ligne passe dans l'autre vue.
- `admin-tchap-sync` : avec `TCHAP_*` et un signalement posté dans le salon (`reports.matrix_event_id`), la décision y est reportée comme un clic sur les boutons de l'assistant (`src/lib/admin/tchap-sync.ts`) : le message du signalement reçoit en tête `✅ Traité par la page admin du site le <date> : page masquée` (ou `laissée en ligne`), puis une réponse dans son fil `Depuis la page admin du site : <texte de l'assistant>`, avec le bouton qui défait (`Remettre en ligne` ou `Masquer la page`). L'assistant traite ce bouton comme les siens. Si Tchap échoue, la décision reste prise, l'annonce finit par `Le salon Tchap n’a pas pu être prévenu.` et une ligne `{"event":"admin.tchap-failed",…}` part sur la sortie d'erreur.

## How to get to it (user POV)

- Adresse directe `/admin`. Aucun lien n'y mène.

## Driving it with agent-browser

Préconditions : base migrée, au moins un cahier publié. Sans signalement en base, en créer de fictifs : `insert into reports (notebook_id, page, reason, comment) select id, 1, 'content', 'Commentaire fictif.' from notebooks where status = 'published' limit 1;`.

- **Tableau de bord.** `notebooks-verify shot admin "/admin"` : le `snapshot` a le `heading` `Administration`, les six chiffres, une `img` dont le nom commence par le nombre de cahiers publiés sur 30 jours, les tableaux `Derniers dépôts reçus` et `Signalements : à traiter (100 au plus)`. Confronter `Cahiers en ligne` à `select count(*) from notebooks where status = 'published'` et le premier dépôt à `select name, status from deliveries order by received_at desc limit 1`.
- **Masquer.** Cliquer `Masquer la page : <page>` : le `status` annonce `La page <n> du cahier <id> est masquée.`, la ligne quitte `À traiter`, `select hidden_at from pages where notebook_id = '<id>' and number = <n>` n'est plus vide, `select status, handled_by from reports where id = '<id>'` donne `hidden | page-admin`.
- **Défaire.** `Historique` : la ligne affiche `Page masquée par page admin le …` et le bouton `Remettre en ligne`, qui remet la page en ligne (`hidden_at` vide, statut `kept`).
- **Laisser en ligne.** Sur un autre signalement : `Signalement traité : la page … reste en ligne.`, `hidden_at` inchangé.

## Gotchas

- Sans connexion, quiconque connaît `/admin` peut masquer ou remettre en ligne des pages. Seuls le `noindex` et l'absence de lien la cachent.
- Les décisions prises ici n'écrivent pas de ligne `bot_audit` : la trace est `reports.handled_by = 'page-admin'` et `handled_at`.
- En dev, la Server Action recharge la page entière au premier clic, le temps que Turbopack compile : attendre le `status` avant de re-`snapshot`.
