# Ingestion des dépôts

Condorcet dépose les cahiers sous forme de ZIP dans `incoming/` du bucket. Le job `ingest` (`src/ingestion/`, compilé en `dist/jobs/ingest.mjs`, lancé par le cron toutes les heures et par `POST /api/deliveries/notify`) déplace chaque dépôt dans `deliveries/`, publie ses cahiers en base, range les images et écrit un rapport JSON dans `reports/`. Trois routes HTTP servent ce circuit : demander une URL signée pour déposer, signaler un dépôt, lire la santé du job. Rien de visible sur le site, sinon les cahiers qui apparaissent ou disparaissent (liste, recherche, carte de l'accueil).

## Sub-features

- `ingest-upload-url` : `POST /api/deliveries/upload-url` avec `Authorization: Bearer <DELIVERY_NOTIFY_TOKEN>` répond `200` `{ delivery, upload_url, report_url, expires_at }`, `no-store`. `delivery` vaut `delivery-AAAA-MM-JJ-HHMM.zip` (minute UTC) ; `upload_url` est un PUT signé vers `incoming/<delivery>` valable 15 min ; `report_url` un GET signé vers `reports/<delivery sans .zip>.json` valable 7 jours. Nom déjà présent dans `incoming/` ou `deliveries/` : `409`, `retry-after: 60`, message `Le dépôt … existe déjà : un seul dépôt par minute.` Sans jeton ou jeton faux : `401` sans corps. Avec `LOCAL_BUCKET_DIR` : `503` `Lien d'envoi indisponible : ce serveur range les dépôts dans un dossier local`.
- `ingest-notify` : `POST /api/deliveries/notify` avec le même jeton répond toujours `202` `{"status":"accepted"}`, `no-store`, corps de la requête ignoré. Le job tourne après la réponse, dans le processus du serveur, au plus une fois toutes les 30 s : un appel plus rapproché ne lance rien, sans le dire. Sans jeton ou jeton faux : `401`.
- `ingest-health` : `GET /api/health` répond `200` `{ status, ingest: { lastRunAt, pendingDeliveries } }`, `no-store`. `status` vaut `ok` si le dernier passage date de moins de 75 min, `degraded` sinon ou s'il n'y en a jamais eu (le site sert ses pages, seul le job est en retard). Base injoignable : `503` `{"status":"error"}`, détail dans les logs seulement.
- `ingest-run` : `bun scripts/ingest-local.ts run` traite `LOCAL_BUCKET_DIR/incoming/` (`data/bucket` par défaut) comme le cron traite le bucket ; un fichier `.partial` est ignoré. Les cahiers publiés apparaissent dans `/notebooks`, `/search` et sur la carte de l'accueil.
- `ingest-layouts` : un dépôt est lu à plat (tous les fichiers à la racine) ou en dossiers (un manifeste `.json` à la racine, un dossier `<id_cahier>/` par cahier), selon qu'un nom du ZIP contient `/` ou non ; un nom refusé (`..`, chemin absolu) ne compte pas. En dossiers : un fichier de `X/` doit appartenir au cahier `X` (`wrong-folder`), un seul niveau (`nested-entry`), les entrées de dossier sont ignorées, une image de cahier à la racine donne `mixed-layout`. Le manifeste (`src/ingestion/schemas/manifest.schema.json`) est contrôlé : `missing-manifest`, `multiple-manifests`, `record-count-mismatch`, `indexed-notebook-missing`, `notebook-not-indexed`, `unsupported-action` (toute action autre que `publish`) ; son `hash` n'est pas vérifié. Les cahiers lus sont les mêmes qu'à plat : même empreinte, mêmes clés d'image. Dans le JSON d'un cahier, `hash` est admis et ignoré, et `transcription: null` (ligne non transcrite, un tampon par exemple) devient une ligne vide, de même empreinte que `""`.
- `ingest-steps` : avec `TCHAP_HOMESERVER_URL`, `TCHAP_ACCESS_TOKEN` et `TCHAP_DELIVERY_ROOM_ID`, le job annonce chaque étape d'un dépôt dans ce salon, un message par étape (`src/ingestion/delivery-steps.ts`) : reçu, renvoi d'un nom déjà traité refusé, vérifié avec le nombre de cahiers, tentative échouée (`n sur 3`, sans la cause), puis l'issue écrite avec le rapport (publié avec les comptes, refusé avec les codes d'erreur, abandonné). Sans ces variables : aucun message. Un envoi échoué écrit `{"event":"ingest.announce-failed",…}` sur la sortie d'erreur sans faire échouer le job.
- `ingest-withdraw` : `bun scripts/ingest-local.ts withdraw <id_cahier> --reason <not_publishable|sensitive_content|source_correction|other>` retire un cahier : page et images en 404, absent de la liste et des recherches (voir `notebooks.md` et `search.md`).

- `ingest-hide-page` : `bun scripts/ingest-local.ts hide-page <id_cahier> <page>` masque une page d'un cahier publié, `show-page` la remet en ligne. Ligne JSON `{"event":"ingest.hide-page","id":…,"page":…,"result":"hidden|already-hidden|not-found"}` (`shown|already-visible|not-found` pour `show-page`), code de sortie 1 pour `not-found`. Un dépôt qui remplace le cahier garde la page masquée si son texte n'a pas changé, sinon la remet en ligne et journalise `ingest.page-unhidden` sur la sortie d'erreur.

## How to get to it (user POV)

- Aucun parcours dans le site : ce sont les appels de Condorcet (`docs/ingestion-protocol.md`), du cron (`cron.json`) et de l'outil de supervision.
- Un visiteur voit seulement le résultat : un cahier publié ou retiré.

## Driving it with agent-browser

Pas de navigateur : `curl` contre le serveur lancé par `notebooks-verify launch`. Jeton : exporter `DELIVERY_NOTIFY_TOKEN=<valeur de test>` avant `launch`, jamais celui d'un environnement déployé.

- **Jeton refusé.** `curl -s -o /dev/null -w "%{http_code}\n" -X POST "$NOTEBOOKS_BASE_URL/api/deliveries/notify"`, puis avec `-H "Authorization: Bearer faux"` : `401` les deux fois. Même contrôle sur `/api/deliveries/upload-url`.
- **Notify.** `curl -s -D - -X POST -H "Authorization: Bearer $DELIVERY_NOTIFY_TOKEN" "$NOTEBOOKS_BASE_URL/api/deliveries/notify"` : `202`, `cache-control: no-store`, `{"status":"accepted"}`. Avec un ZIP de `bun scripts/fake-data/deliver.ts --count 1 --out data/bucket/incoming` et `LOCAL_BUCKET_DIR=data/bucket` : le ZIP passe dans `deliveries/`, `reports/<nom>.json` apparaît, le cahier sort dans `/notebooks`.
- **Upload-url en local.** Même appel sur `/api/deliveries/upload-url` avec `LOCAL_BUCKET_DIR` : `503` et le message ci-dessus. Le cas `200`/`409` demande un vrai bucket S3 : le vérifier sur le staging, en lisant seulement la forme de la réponse, sans déposer.
- **Santé.** `curl -s "$NOTEBOOKS_BASE_URL/api/health"` : `degraded` tant que le job n'a pas tourné depuis 75 min, `ok` juste après `ingest-local.ts run`. Confronter `pendingDeliveries` aux dépôts non traités en base (`src/ingestion/delivery-rows.ts`, `countPendingDeliveries`).
- **Ingestion locale.** Recette complète dans le README (« Ingestion locale ») : `deliver.ts`, puis `ingest-local.ts run`. Le job lance lui-même `refresh_search_counts()` : les nouvelles pages comptent tout de suite dans la recherche.

- **Dépôt en dossiers.** Pas encore de générateur : dézipper un ZIP de `deliver.ts --count 2`, ranger chaque cahier dans `<id>/`, ajouter un manifeste fictif (`schema_version`, `delivery_id`, `created_at`, `record_count`, `index` à `publish`), rezipper dans `incoming/`, puis `ingest-local.ts run` : rapport `applied`, cahiers dans `/notebooks`. Le même contenu déjà publié à plat donne `unchanged`. Retirer un cahier de l'index : rapport `rejected` avec `notebook-not-indexed`.

- **Annonces des étapes.** En local, sans `TCHAP_DELIVERY_ROOM_ID` : `ingest-local.ts run` ne poste rien. Pour voir les messages, poser un salon de test (jamais celui de production) et le compte de service de test, puis lancer un ZIP de `deliver.ts` : « 📥 … reçu », « 🔎 … vérifié : 1 cahier(s) », « ✅ … publié : 1 nouveau(x) cahier(s) … ». Un ZIP défectueux donne « 📥 », puis « ❌ … refusé : … ». Avec un homeserver injoignable : `ingest.announce-failed` sur la sortie d'erreur, rapport écrit quand même.

- **Page masquée et nouvelle version.** Masquer une page, puis livrer le même cahier avec un autre texte sur cette page : la sortie d'erreur de `ingest-local.ts run` porte `{"event":"ingest.page-unhidden",…}` et `select hidden_at from pages where notebook_id = '<id>' and number = <n>` est vide. Avec le même texte, la date reste.

## Gotchas

- `notify` répond `202` même quand il ne lance rien (appel à moins de 30 s du précédent, ou verrou tenu par le cron) : un `202` ne prouve pas qu'un passage a eu lieu. Lire `reports/` ou `lastRunAt`.
- Le job lancé par `notify` tourne dans le processus du serveur, après la réponse : arrêter le serveur juste après l'appel peut l'interrompre.
- `launch` attend `"status":"ok"` ou `"degraded"` : en local, `degraded` est l'état normal.
- Les annonces portent un identifiant de transaction tiré du dépôt et de l'étape : le serveur Matrix ignore un second envoi identique du même compte. Rejouer un test avec le même nom de dépôt peut donc ne rien poster ; prendre un nouvel horodatage.
- Un dépôt posté dans Tchap reçoit aussi la réponse de l'assistant dans le fil du fichier (`bot-deliveries.md`) : si `TCHAP_DELIVERY_ROOM_ID` est ce même salon, il y voit les deux.
- Le dépôt est public : aucune URL signée, aucun nom de bucket ni aucun jeton réel dans une preuve versionnée.
