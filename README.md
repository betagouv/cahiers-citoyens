# Cahiers citoyens

Application Next.js (App Router, TypeScript, Tailwind).

## Prérequis

- Node.js 22
- [Bun](https://bun.sh) : gère les paquets et lance les scripts de `package.json`

## Développement

```bash
bun install
bun dev              # http://localhost:3000
bun run build        # build de production (standalone)
bun run start        # lance le build standalone
bun run check        # typage (tsc --noEmit)
bun run lint
bun run test         # vitest
bun run format       # prettier sur tout le dépôt
```

Le hook pre-commit (Husky) lance le typage et `lint-staged` (Prettier puis ESLint sur les fichiers indexés) ; le hook pre-push lance les tests. La CI GitHub (`.github/workflows/ci.yml`) lance `check`, `lint`, `test` et `build` en parallèle sur chaque pull request et sur `main`, sauf pour un changement de documentation seule ; le job `verifier` résume leur résultat. Conventions de code : `CODING_STANDARDS.md`.

Pour vérifier un changement dans un vrai navigateur (serveur, captures, statuts HTTP) : voir `.claude/skills/verify-notebooks/SKILL.md`.

N'utiliser ni npm, ni yarn, ni pnpm en local : le seul lockfile est `bun.lock`.

`bunfig.toml` refuse toute version publiée depuis moins de 7 jours (`minimumReleaseAge`). Les exemptions temporaires sont listées dans `minimumReleaseAgeExcludes`.

## Fausses données et base locale

En attendant les vrais cahiers, les données de développement sont des faux dépôts Condorcet (ci-dessous), publiés par l'ingestion locale. `scripts/fake-data/generate.ts` produit en plus, à partir des mêmes faux cahiers, un `scan.pdf` et une `transcription.txt` par cahier et un `manifest.jsonl` qui donne le thème de chaque contribution, pour évaluer la recherche plus tard ; le site ne les lit plus. Même graine, même sortie. `data/` est ignoré par git.

```bash
bun scripts/fake-data/generate.ts --count 200 --out data/fake-data --seed 42
```

### Faux dépôts Condorcet

`scripts/fake-data/deliver.ts` produit, à partir des mêmes faux cahiers, un dépôt au format du [protocole](docs/ingestion-protocol.md) : `delivery-AAAA-MM-JJ-HHMM.zip`, avec à la racine, pour chaque cahier, `<id_cahier>.json` et une image par page nommée `<id_cahier>_<numero_page>.png`. L'identifiant imite ceux de Condorcet (`CC_76600_190101_76351_MD_10012` : code postal fictif, date d'ouverture, code INSEE, numéro). Chaque ligne dessinée devient une ligne du JSON, avec son polygone ; quelques pages blanches n'ont aucune ligne. Comme dans l'échantillon reçu, la plupart des images sont des JPEG nommés `.png` ; quelques cahiers ont de vrais PNG ou des `.jpg`. Les images sont stockées telles quelles, le JSON est compressé (Deflate).

```bash
# 10 cahiers, date du dépôt par défaut : 2026-11-24T09:30:00Z
bun scripts/fake-data/deliver.ts --count 10 --seed 42 --out data/deliveries

# Mêmes cahiers, dont 2 modifiés (texte, image ou commune) : remplacements attendus
bun scripts/fake-data/deliver.ts --count 10 --modify 2 --created-at 2026-11-25T09:30:00Z

# Numéros de page avec des trous (1, 3, 4, 7…), admis par le protocole
bun scripts/fake-data/deliver.ts --count 10 --gaps

# Un dépôt défectueux : chaque défaut touche un seul cahier, toujours le même pour une graine
bun scripts/fake-data/deliver.ts --count 10 --defect duplicate-page --defect invalid-image
```

Même graine, mêmes options : mêmes octets, y compris la date des fichiers dans le ZIP, tirée de `--created-at`. Relancer avec une autre `--created-at` reconstruit le même dépôt : chaque JSON et chaque image est identique octet pour octet, seuls le nom du ZIP et ses dates changent. C'est le cas « même contenu rezippé » du premier échange.

`--defect` se répète. Défauts possibles, un par contrôle de la section 4 du protocole :

| Défaut                 | Effet sur le cahier visé                                          |
| ---------------------- | ----------------------------------------------------------------- |
| `missing-image`        | L'image de la dernière page manque                                |
| `unlisted-file`        | L'image d'une page que le JSON n'annonce pas                      |
| `duplicate-page`       | La dernière page revient sous le même numéro                      |
| `decreasing-pages`     | Une page n+1 est insérée avant la dernière page n, avec son image |
| `invalid-page-id`      | La première page a un `id_page` mal formé (`<id>_01`)             |
| `notebook-id-mismatch` | `id_cahier` ne reprend pas le nom du fichier JSON                 |
| `invalid-image`        | La première image n'est ni un JPEG ni un PNG                      |
| `invalid-json`         | Le JSON est tronqué                                               |
| `schema-violation`     | JSON valide, mais la première page n'a pas de `largeur`           |
| `path-traversal`       | Une entrée `../../escape.txt` qui sort de l'archive               |
| `nested-folder`        | Une copie de la première image dans un sous-dossier `scans/`      |

Avec moins de cahiers que de défauts, un cahier en cumule plusieurs. Le script affiche les cahiers modifiés et les défauts injectés.

### Ingestion locale

`scripts/ingest-local.ts` lance le job `ingest` contre un dossier qui tient lieu de bucket (`LOCAL_BUCKET_DIR`, `data/bucket` par défaut) : la clé `incoming/x.zip` est le fichier `data/bucket/incoming/x.zip`. Pour publier des faux cahiers par le même chemin que les vrais, on écrit le dépôt directement dans `incoming/` (`deliver.ts` écrit d'abord un `.partial`, ignoré par le job), puis on lance le job :

```bash
bun scripts/fake-data/deliver.ts --count 10 --out data/bucket/incoming
DATABASE_URL=postgres://localhost:5432/cahiers bun scripts/ingest-local.ts run
DATABASE_URL=postgres://localhost:5432/cahiers bun scripts/ingest-local.ts withdraw <id_cahier> --reason other
```

Sans `ALBERT_API_KEY`, les chunks restent sans embedding et le rapport le signale ; `scripts/embed.ts` les traite ensuite.

Pour que le site serve les images publiées dans ce dossier, ajouter `LOCAL_BUCKET_DIR=data/bucket` à `.env.local` : la route des images lit alors le dossier au lieu du bucket S3 (voir « Consulter les cahiers »). Le chemin relatif vaut pour `bun dev` ; le build standalone change de dossier au démarrage et demande un chemin absolu.

Le schéma de la base est décrit dans `src/db/schema.ts` (Drizzle) et s'applique par les migrations de `drizzle/` (Postgres avec l'extension `vector`). Créer une base locale, appliquer les migrations, puis publier des faux cahiers :

```bash
createdb cahiers
DATABASE_URL=postgres://localhost:5432/cahiers bun run db:migrate
DATABASE_URL=postgres://localhost:5432/cahiers bun run db:seed -- --with-fake-notebooks
```

La dernière commande charge le référentiel géographique puis publie 10 faux cahiers (voir « Remplir la base »).

Après une modification de `src/db/schema.ts`, `bun run db:generate` écrit la migration correspondante dans `drizzle/`, puis `bun run db:migrate` l'applique. `drizzle-kit` ne crée pas les extensions Postgres : la migration personnalisée `drizzle/0000_enable-vector.sql` (créée par `bunx drizzle-kit generate --custom`) active `vector` avant toute table.

Les clés des images en base (`notebooks/<id>/v<version>/<page>.<jpg|png>`) sont relatives à `S3_PREFIX`, dans un bucket privé compatible S3. Les clés d'accès ne doivent jamais être commitées.

Les versions récentes de l'AWS CLI ajoutent par défaut une somme de contrôle que certains stockages compatibles S3 refusent (`trailing checksum is not supported`). Les deux variables `AWS_*_CHECKSUM_*` la désactivent :

```bash
AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required \
aws --region <region> --endpoint-url <endpoint> s3 ls s3://<bucket>/
```

### Référentiel géographique

`departments`, `municipalities` et `municipality_code_history` décrivent toutes les communes de France et rattachent un code INSEE de 2019 (celui des cahiers) à la commune actuelle. Une commune fusionnée depuis 2019 y garde son nom et son département de 2019 : « Béon (01) », aujourd'hui dans Culoz-Béon, se trouve encore par son nom dans la recherche. Sources : geo.api.gouv.fr et le Code officiel géographique de l'Insee (détail dans [la phase 5](docs/ingestion-pipeline/phase-5-database-schema.md)). Le chargement remplace les trois tables dans une transaction ; le relancer donne le même état.

### Remplir la base

`db:seed` charge le référentiel géographique, partout avec la même commande. `scripts/seed.sh` lance `bun scripts/load-geography.ts` si Bun est présent, sinon le job compilé `dist/jobs/load-geography.mjs` sous Node.

```bash
# En local
DATABASE_URL=postgres://localhost:5432/cahiers bun run db:seed [-- --movements-url <csv du COG>]

# En local, avec en plus 10 faux cahiers déposés dans data/bucket/incoming puis publiés par ingest-local
DATABASE_URL=postgres://localhost:5432/cahiers bun run db:seed -- --with-fake-notebooks

# Sur Scalingo, après le build
scalingo run npm run db:seed
```

- `--if-empty` ne charge rien si le référentiel est complet : `departments` a des lignes et tous les anciens codes de `municipality_code_history` ont un nom. Des anciens codes sans nom (chargés avant la migration `0009`) font recharger tout le référentiel. Dans ce mode, une source indisponible (geo.api.gouv.fr ou le CSV de l'Insee) est écrite dans les logs et la commande sort en code 0 ; sans l'option, elle échoue en code 1.
- `--with-fake-notebooks` demande Bun et refuse `NODE_ENV=production` : il ne tourne jamais sur Scalingo. Sans `ALBERT_API_KEY`, les cahiers sont publiés mais le rapport d'ingestion signale les chunks non vectorisés et la commande sort en code 1.
- Le `postdeploy` du `Procfile` lance `npm run db:migrate && npm run db:seed -- --if-empty` : un nouvel environnement (recette, review app) a son référentiel dès le premier déploiement, les suivants n'y touchent pas, sauf pour nommer les anciennes communes au premier déploiement qui suit la migration `0009`. Pour passer au millésime suivant, ou si ce rechargement a échoué (source indisponible, écrit dans les logs), relancer `db:seed` sans `--if-empty`.

### Contributions du Grand Débat

`scripts/import-debate.ts` charge l'export open data du Grand Débat national : les quatre fichiers de contributions en ligne (`democratie-et-citoyennete.csv`…) et les comptes rendus de réunions d'initiative locale (`cr-ril.csv`), rangés dans un même dossier. Il écrit les tables `debate_*` et écarte les contributions mises à la corbeille, les brouillons et les comptes rendus modérés. Relancé, il reprend sans doublon. Le référentiel géographique doit être chargé avant (`db:seed`). Les questionnaires rapides ne sont pas importés.

```bash
DATABASE_URL=postgres://localhost:5432/cahiers bun scripts/import-debate.ts <dossier de l'export>
```

## Consulter les cahiers

`/notebooks` liste les cahiers publiés, 20 par page, avec leur commune et leur nombre de pages. `/notebooks/<id>` affiche chaque page du cahier : son image à côté de sa transcription (l'une sous l'autre sous 768 px), sous une ancre `#page-<n>` que citent les deux recherches. Un index mène à chaque page. Les images portent leurs dimensions et se chargent au fil du défilement, sauf la première. Un id inconnu ou un cahier retiré répond 404 : `src/proxy.ts` vérifie que le cahier est publié avant le rendu. La vérification ne peut pas rester dans la page : avec Cache Components, le serveur envoie l'enveloppe statique précalculée (gabarit, en-tête) dès la requête, donc le statut 200 part avant que la page ne lise la base.

Les images sont servies par `/notebooks/<id>/pages/<n>?v=<version>`, qui lit l'objet dans le bucket privé et le relaie en flux. La route relit en base, à chaque requête, que le cahier est publié et que la version demandée est en ligne : sinon 404. Une version ne change jamais, son adresse non plus : `Cache-Control: private, max-age=31536000, immutable`. `private` réserve ce cache au navigateur, pour qu'aucun cache partagé ne serve encore l'image d'un cahier retiré. Aucune URL du bucket ne sort du serveur.

Variables, à mettre dans `.env.local` en local (ignoré par git, voir `.env.example`) :

- `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET` : le stockage compatible S3.
- `S3_PREFIX` : le dossier du bucket sous lequel se trouvent les clés enregistrées en base.
- `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` : une clé en lecture seule suffit pour afficher les cahiers. Les liens d'envoi de `POST /api/deliveries/upload-url` portent les droits de cette clé : pour que Condorcet puisse déposer, elle doit aussi pouvoir écrire dans `incoming/` (voir plus bas).
- `LOCAL_BUCKET_DIR` (développement seulement) : lit les images dans ce dossier au lieu du bucket.

Le client S3 (`src/lib/s3-storage.ts`) n'envoie de somme de contrôle que si l'opération l'exige (`requestChecksumCalculation` et `responseChecksumValidation` à `WHEN_REQUIRED`), pour la même raison que l'AWS CLI ci-dessus. Sans ces variables ni `LOCAL_BUCKET_DIR`, les pages s'affichent mais les images répondent 503.

## Embeddings

Les chunks sont vectorisés par le modèle `bge-m3` de l'API Albert (`https://albert.api.etalab.gouv.fr/v1`, compatible OpenAI) : 1024 dimensions, la taille de la colonne `chunks.embedding`. Le client vit dans `src/lib/albert.ts`. La clé se passe par la variable `ALBERT_API_KEY` (voir `.env.example`), jamais en dur. `ALBERT_BASE_URL` permet de viser une autre instance.

```bash
DATABASE_URL=… ALBERT_API_KEY=… bun scripts/embed.ts [--batch 32] [--limit N]
DATABASE_URL=… ALBERT_API_KEY=… bun scripts/search.ts "Il n'y a plus de médecin au village" [--limit 5]
```

`embed.ts` ne traite que les chunks dont `embedding` est vide, par lots, et affiche la progression. Le relancer ne refait rien. Après un remplacement, qui réécrit les chunks du cahier, il ne vectorise que les nouveaux. Le job `ingest` lance la même vectorisation après chaque passage. Albert refuse plus de 64 textes par requête : le client découpe au-delà. Il retente trois fois au plus sur 429 et 5xx.

`search.ts` est un outil de test manuel : il vectorise la question et affiche les chunks les plus proches en distance cosinus (distance, cahier, début du texte).

## Recherche

La recherche par lieu et mot-clé de l'accueil (`/search?place=…&q=…`, suggestions et nombres de pages) est décrite dans [docs/search-by-place-and-keyword.md](docs/search-by-place-and-keyword.md).

`/search?q=…` cherche les pages des cahiers qui répondent à une question en langage courant (`src/lib/search/`). Rien n'est rédigé : les pages s'affichent telles que transcrites, comme dans la recherche par lieu.

1. la question est vectorisée par `bge-m3` ;
2. deux recherches tournent en SQL, chacune limitée à 30 passages : plein texte en OU sur les mots de la question (`chunks.search`, classée par `ts_rank`) et vectorielle (distance cosinus sur `chunks.embedding`). Leurs classements sont fusionnés par Reciprocal Rank Fusion (k = 60) ;
3. `bge-reranker-v2-m3` reclasse les 30 candidats et garde les 10 meilleurs. Un passage noté sous 0,01 est écarté : une question hors sujet n'affiche alors rien ;
4. les pages citées par ces passages s'affichent dans l'ordre, une fois chacune (`passage-pages.ts`), avec les mots de la question qu'elles contiennent (même racine française, 3 lettres au moins), surlignés. Une page trouvée par le sens seul l'indique : les vecteurs comparent la phrase entière, sans mot à désigner.

Chaque étape qui appelle Albert peut échouer sans faire tomber la page. Sans embedding, seule la recherche plein texte tourne ; sans reclassement, l'ordre de la fusion est gardé. Un encadré signale la panne d'Albert ; une clé absente ne s'écrit que dans les logs.

Variables : `ALBERT_API_KEY` (sans elle, la recherche se limite au plein texte), `ALBERT_BASE_URL` (facultative).

## Signalements

Le bouton « Signaler » d'une page lue dans la recherche mène à `/report?notebook=<id>&page=<n>`. Le formulaire (motif, commentaire facultatif de 1000 caractères au plus) appelle une Server Action (`src/app/report/actions.ts`) qui poste le signalement dans un salon Tchap, avec le jeton d'un compte de service (`src/lib/tchap.ts`, API client Matrix). Un seul message : l'image scannée de la page, avec le signalement mis en page en légende. Si l'image ne peut être lue ou déposée, le signalement part seul, en texte, et une ligne `{"event":"report.image-failed",…}` part sur la sortie d'erreur. Un signalement au plus toutes les 10 s par conteneur ; au-delà, le formulaire demande de réessayer.

Avant l'envoi, le signalement est enregistré dans la table `reports` (cahier, page, motif, commentaire, date), au statut `open`. Le message Tchap porte son identifiant (`report_id` dans la clé `fr.gouv.cahiers-citoyens.report`), et la ligne garde ensuite l'identifiant du message (`matrix_event_id`). Si la base refuse l'enregistrement, une ligne `report.store-failed` part sur la sortie d'erreur et le signalement part quand même, sans identifiant : il se traite comme avant, sans statut. Le statut passe à `hidden` (page masquée) ou `kept` (laissée en ligne) quand un modérateur tranche dans Tchap, avec son identifiant Matrix (`handled_by`) et la date (`handled_at`) : voir « Assistant Tchap ».

Variables :

- `TCHAP_HOMESERVER_URL` : l'adresse du serveur Matrix du compte de service.
- `TCHAP_ACCESS_TOKEN` : le jeton d'accès de ce compte, membre du salon. Il ne sort jamais du serveur ni des logs.
- `TCHAP_ROOM_ID` : l'identifiant du salon (`!…:…`).

Sans l'une d'elles, le formulaire répond que le signalement n'a pas pu être envoyé, et une ligne `{"event":"report.unsent",…}` part sur la sortie d'erreur.

### Assistant Tchap

Le processus `worker` du `Procfile` (`src/bot/main.ts`, compilé en `dist/jobs/tchap-bot.mjs`) suit les salons du compte de service par `/sync` en attente longue. Il répond à toute mention, dans les salons autorisés et dans un fil : il pose d'abord 👀 sur le message, puis Tchap l'affiche « en train d'écrire » pendant qu'il prépare sa réponse. Il garde le jeton de synchronisation dans `bot_state` : après un redémarrage, il reprend là où il s'était arrêté, et au tout premier démarrage il ne répond pas à l'historique. Il y garde aussi son appareil Matrix, qui lui fait lire les salons chiffrés (voir « Appareil de chiffrement »). Chaque réponse, envoyée ou échouée, est inscrite dans `bot_audit`, sans le texte du message, sauf la question posée à l'assistant (voir « Questions sur la base »).

L'assistant lit la base, il n'y écrit jamais. Il la lit avec un utilisateur Postgres en lecture seule (`DATABASE_READONLY_URL`), et toute écriture passe par l'API du site, protégée par un jeton partagé (`BOT_API_TOKEN`). L'assistant lira bientôt du texte qui vient du public, les commentaires des signalements : une injection dans ce texte ne doit pouvoir ni écrire en base, ni atteindre un autre secret. Ses outils sont bornés en conséquence : le modèle n'exécute pas de code, il n'a que du SQL en lecture seule et, si Matomo est configuré, la lecture des rapports d'audience agrégés avec un jeton en lecture. L'assistant tourne dans sa propre app Scalingo, déployée depuis ce dépôt, qui ne détient ni `DATABASE_URL` ni aucun autre secret du site (voir « Mise en place de l'assistant »). En défense en profondeur, au démarrage, `src/bot/bot-env.ts` efface encore toutes les variables hors liste blanche (`TCHAP_*`, `BOT_*`, `ALBERT_*`, `DATABASE_READONLY_URL` et celles du système) : une variable du site posée là par erreur, `DATABASE_URL`, une `S3_*` ou un autre jeton, ne lui parviendrait pas.

Les routes de l'API, toutes sous `/api/bot/` (`src/app/api/bot/`, contrat dans `src/lib/bot-api/contract.ts`) :

- `POST /api/bot/pages/hide` et `POST /api/bot/pages/show`, corps `{"notebookId": "<id>", "page": <n>}` : masquent la page ou la remettent en ligne, comme `ingest hide-page` et `ingest show-page`, et répondent `200 {"result": "<résultat>"}` (`hidden`, `already-hidden`, `shown`, `already-visible` ou `not-found`).
- `POST /api/bot/audit`, corps `{"matrixUser", "room", "tool", "params", "outcome", "confirmedBy"?}` : inscrit une ligne dans `bot_audit` et répond `204`.
- `POST /api/bot/epoch`, corps ignoré : donne au worker qui démarre une génération plus grande que les précédentes (`worker.epoch` dans `bot_state`) et répond `200 {"epoch": <n>}`.
- `PUT /api/bot/crypto-state`, corps `{"epoch": <n>, "token": "<jeton>", "deviceId": "<appareil>", "store": "<base64>"}` : garde dans `bot_state`, en une seule requête, le jeton de synchronisation et l'instantané chiffré de l'appareil, et répond `204`. Si `epoch` n'est plus la génération courante, rien n'est écrit et la route répond `409`. Un instantané de plus de 8 Mo est refusé (`400`).
- `POST /api/bot/deliveries`, corps ignoré : les URL signées d'un dépôt, comme `POST /api/deliveries/upload-url` (voir « Tâches planifiées ») : `200 {"delivery", "upload_url", "report_url", "expires_at"}`, `409` avec `Retry-After: 60` si un dépôt de la même minute existe, `503` avec `LOCAL_BUCKET_DIR`.
- `POST /api/bot/deliveries/notify`, corps ignoré : lance l'ingestion comme `POST /api/deliveries/notify` et répond `202 {"status":"accepted"}`. Les deux routes partagent la même limite : un passage au plus toutes les 30 s par conteneur.
- `POST /api/bot/reports/status`, corps `{"reportId": "<uuid>", "status": "hidden" | "kept", "handledBy": "<identifiant Matrix>"}` : inscrit la décision d'un modérateur sur un signalement, avec la date du serveur, et répond `200 {"result": "updated", "handledAt": "<date ISO>"}`, ou `200 {"result": "not-found"}` pour un signalement inconnu. `hidden` règle aussi les autres signalements encore `open` de la même page ; `kept` ne règle que celui-là. La dernière décision l'emporte.
- `PUT /api/bot/rooms/allowed`, corps `{"epoch": <n>, "roomId": "<salon>", "approvedBy": "<identifiant Matrix>", "approvedAt": "<date ISO>", "mac": "<base64>"}` : inscrit ou remplace un salon autorisé dans `bot_rooms`, avec son sceau, et répond `204`. `DELETE` sur la même route, corps `{"epoch": <n>, "roomId": "<salon>"}`, le retire. Le site ne vérifie pas le sceau : il n'en a pas la clé (voir « Salons autorisés »).
- `PUT /api/bot/rooms/requests`, corps `{"epoch": <n>, "roomId": "<salon>", "status": "pending", "inviter": "<identifiant Matrix>"}`, ou `status` à `accepted`, `refused` ou `expired` avec `decidedBy` : inscrit l'état d'une demande d'entrée dans un salon et répond `204`.

Ces trois écritures répondent `409`, sans rien écrire, si `epoch` n'est plus la génération courante, comme `PUT /api/bot/crypto-state`.

Chaque appel porte `Authorization: Bearer <BOT_API_TOKEN>`, comparé à temps constant. Sans `BOT_API_TOKEN` sur le site : `503`. Jeton absent ou faux : `401`. Corps invalide : `400`. Ces refus partent sans corps. Côté assistant, le client (`src/bot/bot-api.ts`) coupe un appel après 10 s, et un statut hors 2xx devient une erreur qui ne porte que ce statut (`API du site en 503`).

Il masque une page signalée, la remet en ligne ou la laisse en ligne, d'un clic sur un « bouton ». Matrix n'a pas de boutons : une réaction en texte libre en tient lieu, et Tchap (web et mobile) ajoute la même réaction d'un clic.

1. Le formulaire `/report` poste le signalement, puis y réagit avec « Masquer la page » et « Laisser en ligne ». Le message porte la page, et l'identifiant du signalement en base, dans sa clé `fr.gouv.cahiers-citoyens.report`. Si une réaction échoue, une ligne `report.button-failed` part sur la sortie d'erreur et le signalement reste transmis.
2. Un modérateur (compte listé dans `TCHAP_MODERATOR_IDS`) clique sur un bouton. L'assistant relit le message visé : seul un message de son propre compte qui porte la clé compte. « Masquer la page » masque la page aussitôt, comme `ingest hide-page`, sans aperçu ni délai ; « Laisser en ligne » n'y touche pas.
3. Il répond dans le fil du signalement (« Page 3 du cahier … masquée. », ou « Signalement traité : page laissée en ligne. »). La réponse porte la même clé, et l'assistant y réagit avec le bouton qui défait la décision : « Remettre en ligne » après un masquage, « Masquer la page » sinon. Un clic sur « Remettre en ligne » remet la page en ligne, comme `ingest show-page`. Après « Cette page n’est plus en ligne. » ou un échec, aucun bouton.
4. Pour un signalement enregistré en base, l'assistant inscrit la décision par `POST /api/bot/reports/status` : `hidden` après « Masquer la page », `kept` après « Laisser en ligne » ou « Remettre en ligne ». Il modifie ensuite le signalement d'origine (une modification Matrix, `m.replace`) pour y afficher en tête « ✅ Traité par <nom affiché> le <date, heure de Paris> : page masquée » ou « … : laissée en ligne ». Le nom vient du profil Matrix du modérateur, à défaut son identifiant. La modification repart toujours du message tel que posté : une nouvelle décision remplace la ligne précédente. Si l'API échoue, l'assistant écrit `bot.report-status-failed` et le signalement reste `open` ; si la modification échoue, `bot.edit-failed`, sans nouvel essai : le statut en base fait foi. Rien de cela quand la page n'a pas pu être modifiée, ni pour un signalement sans identifiant (plus ancien, ou enregistré sans la base) ni pour un avis d'ingestion : les boutons y marchent comme avant, sans statut.

Le même texte cliqué par un autre compte, ou posé sur un autre message, est ignoré sans réponse. Rejoué après un redémarrage, un clic ne double ni la réponse, ni le bouton, ni la modification : leurs identifiants de transaction viennent de la réaction (`button-<id>`, `button-react-<id>`, `button-edit-<id>`). La ligne de `bot_audit` porte `hide_page`, `show_page` ou `keep_page`, le modérateur dans `matrix_user` et `confirmed_by`, et le message visé dans `targetEventId`. Une décision inscrite en base ajoute une ligne `report_status`, avec `reportId` et `status` dans `params`, et `updated`, `not-found` ou `failed` dans `outcome`.

Pour un signalement plus ancien, sans bouton, un modérateur mentionne l'assistant dans son fil avec « masque » (ou « cache », « dépublie ») ou « démasque » (ou « remets en ligne », « réaffiche »). Accents et majuscules ne comptent pas. L'assistant relit le message en tête du fil, où la page vient de la clé ou, à défaut, de la ligne `Cahier <id>, page <n>`, puis agit comme pour un clic : même réponse, même bouton inverse, même statut si le signalement en a un.

Le salon des signalements (`TCHAP_ROOM_ID`) doit donc être un salon autorisé (voir « Salons autorisés »). Une mention seule, sans autre texte, reçoit l'aide : « Bonjour <prénom>, je suis Doli… », puis la liste de ce que fait l'assistant (modérer avec les réactions, « masque » ou « démasque » dans le fil, poser une question, déposer un .zip). Une commande hors d'un fil, d'un compte qui n'est pas modérateur, ou dans un fil qui ne commence pas par un signalement, reçoit une réponse qui le dit.

Les messages fixes de l'assistant (aide, refus, erreurs, dépôts) sont mis en page par `src/bot/rich-message.ts` : paragraphes courts, listes et gras en HTML de Matrix (`formatted_body`), avec le même texte sans balise dans `body`. Chaque valeur insérée (nom de fichier, nom du dépôt, message d'erreur) est échappée : elle s'affiche telle quelle, jamais lue comme du HTML ou du Markdown. Les résultats des boutons restent en texte.

L'assistant appelle parfois son interlocuteur par son prénom : le premier mot de son nom affiché Tchap (`GET /_matrix/client/v3/profile/{userId}/displayname`), `Camille` pour `Camille Martin [DINUM]`, s'il est fait de lettres (accents, tirets et apostrophes compris). Le nom affiché est gardé en mémoire par compte jusqu'au redémarrage ; un échec n'est pas gardé. Si le nom ne se lit pas, l'assistant écrit `bot.lookup-failed` et répond sans prénom. Le prénom sert dans l'aide, dans l'accusé de réception d'un dépôt, et pour le modèle, qui ne reçoit que lui.

#### Questions sur la base

Un modérateur mentionne l'assistant avec une question, dans un fil ou hors fil : « combien de cahiers sont publiés ? », « quelles communes ont le plus de pages masquées ? ». L'assistant pose 👀, s'affiche « en train d'écrire », puis répond en français, en quelques phrases, dans le fil du message (ou dans un nouveau fil dont le message devient la racine). Tout texte après la mention qui n'est pas une commande est une question. Un texte qui contient « ? » ou commence par un mot interrogatif (« combien », « quelles », « liste »…) est toujours une question, même s'il contient « masqué » : il ne masque jamais rien. Un compte hors de `TCHAP_MODERATOR_IDS` reçoit « Désolé, seul un modérateur peut me poser des questions sur les cahiers. »

Le modèle (Albert, API compatible OpenAI, appelée par le Vercel AI SDK, `src/bot/agent/`) reçoit des consignes en français et le schéma de la base, tiré du schéma Drizzle (`src/bot/agent/schema-description.ts`) : chaque table et vue avec ses colonnes et leur type, et une note pour les tables utiles. Il dispose de l'outil `query_database({sql})` (et de `query_analytics` si Matomo est configuré, voir plus bas), et de 6 appels au plus, le dernier sans outil pour l'obliger à conclure. Chaque requête :

- tourne sur la connexion en lecture seule (`DATABASE_READONLY_URL`), dans une transaction `BEGIN READ ONLY` avec `SET LOCAL statement_timeout = '5s'`, annulée à la fin (`ROLLBACK`) ;
- est refusée si elle contient un `;` ailleurs qu'à la fin, pour qu'elle ne puisse pas clore la transaction ;
- rend au plus 50 lignes en JSON, chaque cellule coupée à 300 caractères, avec `truncatedRows` et `truncatedCells` quand c'est le cas ;
- rend une erreur SQL au modèle, en texte, pour qu'il corrige sa requête.

Si `BOT_MATOMO_URL`, `BOT_MATOMO_SITE_ID` et `BOT_MATOMO_TOKEN` sont posées, le modèle a un second outil, `query_analytics({method, period, date, segment?, params?})`, pour les questions sur l'audience du site : « combien de visites cette semaine ? », « quelles pages sont les plus vues ce mois-ci ? », « d'où viennent les visiteurs ? ». Il appelle l'API Reporting de Matomo (`src/bot/agent/query-analytics.ts`).

À la première question, l'assistant lit le catalogue des rapports du site (`API.getReportMetadata`, en français) : la liste dépend des modules installés sur l'instance et des réglages du site (objectifs, recherche interne, dimensions personnalisées). Il le garde jusqu'au redémarrage : un objectif ajouté dans Matomo apparaît après le prochain redémarrage du worker. Si Matomo ne répond pas, l'assistant écrit `{"event":"bot.analytics-unavailable","error":…}`, répond sans l'outil d'audience et réessaie à la question suivante. Le catalogue, groupé par catégorie, va dans les consignes du modèle : il ne demande que des rapports qui existent, et à « que peux-tu me dire sur l'audience ? » il présente les catégories avec une question d'exemple pour chacune. L'aide (une mention seule) annonce alors aussi le suivi de l'audience.

Chaque appel :

- part en `POST` sur `<BOT_MATOMO_URL>/index.php`, le jeton dans le corps, jamais dans l'adresse ;
- vise le seul site `BOT_MATOMO_SITE_ID`, que le modèle ne peut pas changer (`idSite`, `token_auth`, `module`, `format` et les autres paramètres fixés par l'assistant sont refusés dans `params`) ;
- est refusé avant tout appel s'il ne vise pas un rapport du catalogue ou l'une des lectures transverses `API.get`, `API.getRowEvolution` (dont le rapport visé, `apiModule` et `apiAction`, suit la même règle), `API.getReportMetadata`, `API.getSegmentsMetadata`, `Live.getCounters`, `Annotations.getAll` et `Transitions.getTransitionsForPageUrl` ou `…ForPageTitle`. Les modules `Live` (le détail visite par visite), `UserId`, `MultiSites`, `UsersManager` et `SitesManager` sont retirés du catalogue, et `API.getProcessedReport`, qui lirait n'importe quel module, n'est pas permis ;
- rend 30 lignes par rapport sauf `filter_limit` contraire, une réponse coupée à 8000 caractères avec `truncated`, et l'erreur de Matomo au modèle.

Dans `bot_audit`, chaque appel s'ajoute aux `queries` sous la forme `matomo VisitsSummary.get period=day date=yesterday`, sans jeton. Sans l'une des trois variables, l'outil n'existe pas et les consignes ne parlent pas de Matomo.

Dans tout fil où l'assistant a déjà écrit (réponse à une question, aide, signalement, dépôt), un modérateur peut lui parler sans le mentionner (« tu peux détailler ? ») : l'assistant relit le fil (sa racine et ses dernières réponses) et répond. Dans un fil où il n'a jamais écrit, il se tait. Une relance, ou une question posée en le mentionnant dans un tel fil, transmet au modèle l'échange déjà tenu : les 12 derniers messages, chacun coupé à 1000 caractères, sans la mention. Si le fil ne se relit pas, l'assistant écrit `bot.lookup-failed`, répond sans historique à une mention et se tait sur une relance. Un message sans mention d'un compte qui n'est pas modérateur reste ignoré.

Le caractère de l'assistant, Doli, son ton, la mise en page de ses réponses et ce qu'il sait du salon sont écrits en prose dans `src/bot/agent/soul.md` : on le modifie sans toucher au code. esbuild l'intègre au worker comme texte (`scripts/build-jobs.mjs`), et `instructions.ts` y ajoute les règles techniques, les traductions des valeurs et le schéma de la base.

La réponse est mise en page. Le modèle l'écrit en Markdown court, sans pavé : la réponse directe d'abord en une phrase, une ligne vide, puis les détails en phrases courtes (une idée par ligne, 3 lignes au plus par paragraphe), en liste dès 2 éléments, les chiffres clés en gras, avec des liens, sans titre ni tableau. Il connaît le prénom de son interlocuteur et l'emploie de temps en temps, pas à chaque message. Les consignes lui demandent d'écrire les valeurs codées en mots (`published` devient « en ligne », `open` « à traiter », `kept` « laissée en ligne », etc. : une table typée sur les listes du schéma, dans `src/bot/agent/instructions.ts`), les dates à l'heure de Paris (« 9 déc. à 17:33 »), et de lier chaque page citée à `<BOT_API_URL>/notebooks/<id>#page-<n>`. `src/bot/markdown-message.ts` convertit ce Markdown (avec `marked`) en HTML de Matrix (`format: "org.matrix.custom.html"`, `formatted_body`) et en texte brut lisible (`body`) pour les clients sans HTML. Le HTML écrit par le modèle, qui peut recopier un commentaire du public, s'affiche échappé, jamais interprété. Seules sortent les balises `p`, `strong`, `em`, `del`, `ul`, `ol`, `li`, `a`, `code`, `pre`, `br` et `blockquote`, et un lien qui n'est pas en `http` ou `https` (`javascript:`, `data:`, `mailto:`) garde son texte et perd son lien. Un identifiant Matrix cité (`@nom:serveur`) devient un lien `https://matrix.to/#/@nom:serveur`, que Tchap affiche comme une pastille au nom du compte. La réponse porte `"m.mentions": {}` : elle ne notifie personne.

La réponse est coupée à 3000 caractères. Si le modèle ou la base échouent, l'assistant répond « Désolé, je n’ai pas pu répondre à cette question. » puis « Réessayez dans un moment, ou reformulez-la. » et écrit `bot.ask-failed` sur la sortie d'erreur. La ligne de `bot_audit` porte l'outil `ask`, la question (500 caractères au plus) et les requêtes lancées (1000 caractères au plus) dans `params`, plus `followUp: "true"` pour une relance, et `answered` ou `failed` dans `outcome`.

Le vrai garde-fou est l'utilisateur Postgres en lecture seule : la transaction `READ ONLY`, le délai et le refus du `;` s'y ajoutent. Le modèle ne voit que ce que cet utilisateur peut lire (voir « Mise en place de l'assistant ») et n'a aucun autre outil : ni réseau, ni écriture, ni secret.

Variables : `ALBERT_API_KEY`, `ALBERT_BASE_URL` (facultative, l'API publique d'Albert par défaut) et `BOT_CHAT_MODEL` (facultative, `gpt-oss-120b` par défaut). `BOT_API_URL` donne aussi l'adresse des liens vers les pages ; sans elle (en ligne de commande), le modèle cite les cahiers sans lien. Le modèle doit savoir appeler des outils. Sans `ALBERT_API_KEY`, l'assistant écrit `{"event":"bot.ask-unconfigured"}` une fois au démarrage, répond aux questions « Je ne peux pas encore répondre aux questions. » puis « L’accès au modèle de langue n’est pas configuré. », et les boutons et commandes marchent comme avant.

En local, la même question se pose sans Tchap, en ligne de commande. Elle n'utilise que `DATABASE_READONLY_URL`, jamais `DATABASE_URL`, et affiche chaque requête lancée, son nombre de lignes ou son erreur, puis la réponse :

```bash
bun --env-file=<fichier d'environnement> src/bot/agent/ask-cli.ts "combien de cahiers sont publiés ?"
```

Code de sortie : 0 pour une réponse, 1 pour un échec ou une variable manquante, 2 sans question.

Variables : `TCHAP_HOMESERVER_URL` et `TCHAP_ACCESS_TOKEN` (comme pour les signalements), `DATABASE_READONLY_URL` (l'utilisateur en lecture seule), `BOT_API_URL` (l'adresse du site, sans chemin), `BOT_API_TOKEN` (le même jeton que sur le site, par exemple `openssl rand -hex 32`), `TCHAP_ADMIN_IDS` (comptes qui acceptent ou refusent l'entrée de l'assistant dans un salon, séparés par des virgules ; voir « Salons autorisés »), `TCHAP_MODERATOR_IDS` (comptes qui peuvent masquer une page ou la remettre en ligne, séparés par des virgules ; vide, personne ne le peut) et `BOT_CRYPTO_PASSPHRASE` (la phrase qui chiffre les clés de son appareil, par exemple `openssl rand -hex 32` ; voir « Appareil de chiffrement »). `TCHAP_BOT_ROOM_IDS` (salons à reprendre en base au démarrage, séparés par des virgules) est facultative, et à supprimer une fois la reprise faite. Le compte rejoint seul un salon autorisé où on l'invite ; pour un autre salon, il demande aux admins. L'assistant lit les salons chiffrés, mais y répond encore en clair (voir « Appareil de chiffrement »). Tchap chiffre d'office un salon créé avec le preset `private_chat` : un salon sur invitation non chiffré se crée avec le preset `public_chat` et, dans `initial_state`, un événement `m.room.join_rules` à `invite`.

Il ne lit pas `DATABASE_URL`. S'il lui manque une variable obligatoire, il écrit `{"event":"bot.unconfigured","missing":[…]}` sur la sortie d'erreur, avec le nom des variables absentes et jamais leur valeur, puis sort en échec. Une adresse invalide dans `DATABASE_READONLY_URL` ou `BOT_API_URL` donne `bot.failed`, sans recopier l'adresse. Ses autres lignes JSON : `bot.started` au démarrage (compte, appareil, clé d'identité, `restored` quand l'appareil a retrouvé ses clés, et `epoch`, sa génération), `bot.superseded` (un worker plus récent a pris la main : celui-ci ne lit ni n'écrit plus rien et attend `SIGTERM`), `bot.decrypt-failed` (un message chiffré illisible, ignoré : salon, identifiant et code d'erreur, jamais le texte), `bot.device-changed` (le jeton d'accès désigne un autre appareil que celui gardé en base), `bot.crypto-request-failed` (une requête de l'appareil, publication ou recherche de clés, a échoué : elle repart au lot suivant), `bot.crypto-request-skipped` (une requête que l'assistant n'envoie pas encore), `bot.cycle-failed` quand un cycle échoue (il attend alors de 5 à 60 s avant de reprendre), `bot.waiting-for-schema` (au démarrage, une table du site manque encore : `relation` et `retryInMs`, voir « Ordre de déploiement »), `bot.reply-failed`, `bot.react-failed` (une réaction, 👀 ou bouton, n'a pas pu être posée), `bot.join-failed`, `bot.room-allowed` (un salon entre dans la liste : salon et `by`, l'admin ou `TCHAP_BOT_ROOM_IDS`), `bot.room-removed` (l'assistant a quitté le salon, ou en a été exclu), `bot.room-seal-invalid` (une ligne de `bot_rooms` au sceau invalide, ignorée), `bot.room-request-failed` (une demande aux admins n'a pas pu partir), `bot.room-decision-failed` (rejoindre ou refuser le salon a échoué après le clic d'un admin), `bot.lookup-failed` (un message à relire est introuvable, ou la liste `m.direct` illisible au démarrage), `bot.action-failed` (l'API du site refuse un masquage), `bot.report-status-failed` (l'API du site refuse le statut d'un signalement), `bot.edit-failed` (le signalement d'origine n'a pas pu être modifié), `bot.ask-failed` (une question sans réponse), `bot.ask-unconfigured` (pas d'`ALBERT_API_KEY`), `bot.analytics-unavailable` (le catalogue de Matomo ne se lit pas), `bot.delivery-failed` (un dépôt envoyé dans Tchap a échoué à une étape), et `bot.failed` s'il ne peut pas démarrer. Il s'arrête sur `SIGTERM` ou `SIGINT` à la fin du cycle en cours, sans finir une attente en cours.

En local, après `bun run build` :

```bash
BOT_API_TOKEN=jeton-local DATABASE_URL=postgres://localhost:5432/cahiers npm start
DATABASE_READONLY_URL=postgres://lecteur@localhost:5432/cahiers BOT_API_URL=http://localhost:3000 BOT_API_TOKEN=jeton-local \
  BOT_CRYPTO_PASSPHRASE=phrase-locale TCHAP_HOMESERVER_URL=… TCHAP_ACCESS_TOKEN=… TCHAP_ADMIN_IDS=… node dist/jobs/tchap-bot.mjs
```

Puis inviter le compte dans un salon, accepter la demande reçue en privé avec ✅, et l'y mentionner : la réponse arrive dans un fil.

#### Appareil de chiffrement

Les salons privés de Tchap sont chiffrés. Pour y lire et y écrire, l'assistant a son propre appareil Matrix, celui du jeton d'accès (`device_id` de `/whoami`), avec ses clés ; [la note de conception](docs/bot-encrypted-rooms.md) découpe le chantier. Pour l'instant, l'appareil publie ses clés, les garde et déchiffre les messages reçus ; les réponses partent encore en clair.

Les clés viennent de `@matrix-org/matrix-sdk-crypto-wasm` (`OlmMachine`, le cœur de chiffrement d'Element), qui les stocke dans IndexedDB, fourni en mémoire par `fake-indexeddb` (`src/bot/crypto-device.ts`). À chaque lot de `/sync`, l'assistant lui passe les messages entre appareils (`to_device`), les appareils changés (`device_lists`) et les compteurs de clés, puis envoie les requêtes qu'il demande (`/keys/upload`, `/keys/query`, `/keys/claim`, `/keys/signatures/upload`, `/sendToDevice`). Il déchiffre ensuite les messages chiffrés du lot, puis ceux qu'il relit (`fetchEvent`, `fetchThread`), avant de les analyser : un message illisible écrit `bot.decrypt-failed` et il est ignoré. Après le lot, il copie tout IndexedDB (`src/bot/indexed-db-snapshot.ts`) et l'envoie avec le jeton à `PUT /api/bot/crypto-state` : le jeton n'avance jamais sans les clés reçues dans le même lot. Au démarrage, il prend une génération (`POST /api/bot/epoch`), relit les deux en lecture seule et rouvre l'appareil dessus. Chaque écriture porte la génération, et le site refuse celle d'une génération dépassée : quand un redéploiement fait tourner deux conteneurs ensemble, l'ancien écrit `bot.superseded` et cesse de lire et d'écrire, sans écraser les clés reçues par le nouveau.

Les valeurs du stockage sont chiffrées par `BOT_CRYPTO_PASSPHRASE`, qui n'existe que dans l'app de l'assistant : ni la base ni le site ne lisent ses clés. Changer cette phrase rend l'instantané illisible et l'assistant sort en `bot.failed` (`An object failed to be decrypted while unpickling`) ; il faut alors effacer les lignes `crypto.*` de `bot_state`. Un nouveau jeton d'accès donne un nouvel appareil : l'assistant écrit `bot.device-changed`, repart d'un stockage vide, et l'ancien appareil est à supprimer dans Tchap.

#### Salons autorisés

L'assistant n'agit que dans les salons de `bot_rooms`. Invité ailleurs, il écrit en privé à chaque compte de `TCHAP_ADMIN_IDS` : qui l'invite, le nom du salon, le nombre de membres, s'il est chiffré. Un admin répond par une réaction : ✅, l'assistant rejoint le salon, l'inscrit et le confirme ; ❌, il refuse l'invitation et le confirme. Seule compte la réaction d'un compte de `TCHAP_ADMIN_IDS`. Sans cette variable, une invitation hors liste est ignorée. Exclu, banni ou sorti d'un salon, l'assistant le retire de la liste. La conversation privée sert aussi à parler à l'assistant : un admin y écrit sans le mentionner, et il répond comme à une mention dans un salon autorisé ; les questions et les commandes restent réservées à `TCHAP_MODERATOR_IDS`. Tout autre compte y est ignoré. [La note de conception](docs/bot-room-approval.md) détaille le parcours.

Chaque ligne de `bot_rooms` porte un sceau (HMAC-SHA256) dont la clé dérive de `BOT_CRYPTO_PASSPHRASE` : une ligne écrite à la main, ou par le site, n'en a pas de valide. L'assistant ignore une telle ligne et écrit `bot.room-seal-invalid`. Au démarrage, il inscrit, scellés, les salons de `TCHAP_BOT_ROOM_IDS` absents de la base ; relancer ne réécrit rien. Changer `BOT_CRYPTO_PASSPHRASE` invalide les sceaux : les salons sont alors à faire accepter de nouveau.

#### Dépôt de cahiers

Un modérateur envoie un fichier `.zip` dans un salon autorisé (un message Matrix `m.file`). L'extension compte, sans tenir compte de la casse ; un autre fichier est ignoré sans réponse. Un compte qui n'est pas modérateur reçoit « Désolé, seul un modérateur peut déposer des cahiers. » L'assistant n'a ni accès S3 ni `DATABASE_URL` : il passe par le site et par les URL signées.

1. Il pose 👀 sur le fichier et s'affiche « en train d'écrire ».
2. Il télécharge le fichier depuis Tchap, par l'API de médias authentifiée (`/_matrix/client/v1/media/download/…`, `src/lib/tchap-media.ts`).
3. Il demande les URL signées par `POST /api/bot/deliveries`. Le nom du dépôt vient de l'heure de la demande, pas du nom du fichier.
4. Il envoie le ZIP par le PUT signé vers `incoming/<nom>`, sans en-tête.
5. Il lance l'ingestion par `POST /api/bot/deliveries/notify`. Si cet appel échoue, il écrit `bot.delivery-failed` et le cron horaire traitera le dépôt.
6. Il répond dans le fil du fichier : « Merci <prénom>, dépôt bien reçu. », la liste « Fichier : <nom du fichier> » et « Enregistré sous : <nom du dépôt> », puis « Je publie le rapport ici dès qu’il est prêt, d’ici quelques minutes. »

Attendre le rapport ne bloque pas la synchronisation. L'assistant garde en mémoire la liste des dépôts reçus. Après chaque lot de `/sync`, il relit une fois le rapport de chacun par le GET signé (`report_url`) ; un `404` ou un `403` veut dire « pas encore écrit ». Dès qu'il le trouve, il poste le résultat dans le fil du fichier, mis en page :

- publié : « ✅ <nom du dépôt> est publié. Cahiers : », puis la liste « Nouveaux », « Remplacés », « Inchangés » avec leur nombre en gras ;
- refusé : « ❌ <nom du dépôt> est refusé, rien n’est publié. », « <n> erreur(s) : », puis une puce par erreur (`<cahier>, page <n> : <message>`, sans les parties absentes, 150 caractères au plus), 20 au plus, puis « … et <k> autre(s). » ;
- en échec : « ⚠️ <nom du dépôt> n’a pas pu être traité de notre côté. » puis « L’équipe est prévenue, vous n’avez rien à renvoyer. »

Les messages d'erreur et le nom du fichier viennent du ZIP : ils sont échappés, jamais lus comme du HTML ou du Markdown, et la réponse porte `"m.mentions": {}`. Sans rapport 75 min après la réception, l'assistant cesse d'attendre et répond « Toujours pas de rapport pour <nom du dépôt> après 75 min. » puis « L’équipe est prévenue par les alertes de l’ingestion. » La liste vit en mémoire seulement : après un redémarrage, le rapport d'un dépôt déjà reçu n'est pas posté. Il reste dans `reports/` et dans les alertes de l'ingestion.

En cas d'échec, l'assistant répond dans le fil et écrit `{"event":"bot.delivery-failed","step":"<étape>","error":"<statut>"}` sur la sortie d'erreur, sans URL signée ni jeton :

- un dépôt existe déjà pour cette minute (`409`) : « Un dépôt vient déjà d’être reçu cette minute. » puis « Renvoyez le fichier dans une minute. » ;
- téléchargement, lien d'envoi ou envoi en échec : « Je n’ai pas pu déposer ce fichier. » puis la raison, avec l'étape `download`, `offer` ou `upload`. Un rapport illisible donne l'étape `report` et se relit au lot suivant.

Les réponses ont des identifiants de transaction tirés du fichier (`delivery-<id>`, `delivery-report-<id>`) : un envoi rejoué n'est pas dupliqué. Un lot rejoué ne redépose pas un fichier dont le rapport est encore attendu. Chaque étape inscrit une ligne dans `bot_audit` avec l'outil `delivery` et, dans `params`, `eventId`, `filename` et `delivery` (plus `error` sur un échec). `outcome` vaut `received`, `taken` ou `failed` à la réception, puis `applied`, `rejected`, `failed` ou `no-report` pour le rapport.

#### Mise en place de l'assistant

L'assistant tourne dans sa propre app Scalingo, déployée depuis ce même dépôt et automatiquement depuis `main`, comme le site. Elle ne lance que le `worker` du `Procfile` et n'a pas de `DATABASE_URL` : son `postdeploy` et le cron `ingest` ne font rien (voir plus bas). Mise en place :

1. Créer l'utilisateur en lecture seule sur la base du site, avec au moins le droit de lire `bot_state` :

   ```sql
   CREATE ROLE bot_reader LOGIN PASSWORD '<mot de passe>';
   GRANT USAGE ON SCHEMA public TO bot_reader;
   GRANT SELECT ON bot_state, bot_rooms, bot_room_requests TO bot_reader;
   ```

   Pour les questions sur la base, lui donner aussi la lecture des tables à interroger, par exemple toutes (tables et vues) : `GRANT SELECT ON ALL TABLES IN SCHEMA public TO bot_reader;`. Une table créée ensuite n'est pas couverte : relancer le `GRANT`, ou ajouter `ALTER DEFAULT PRIVILEGES … GRANT SELECT ON TABLES TO bot_reader`. Une table refusée donne au modèle l'erreur `permission denied`, et il le dit. La table `reports` (migration `0012_reports.sql`) en fait partie : pour que l'assistant réponde à « quels signalements ne sont pas encore traités ? », lancer après la migration `GRANT SELECT ON reports TO bot_reader;`. De même, après la migration `0016_bot-rooms.sql`, sur une base où l'utilisateur existe déjà : `GRANT SELECT ON bot_rooms, bot_room_requests TO bot_reader;`. Sans ce droit, l'assistant sort en `bot.failed` au démarrage.

2. Sur l'app du site : `BOT_API_TOKEN`, pour les signalements `TCHAP_HOMESERVER_URL`, `TCHAP_ACCESS_TOKEN`, `TCHAP_ROOM_ID`, pour la page `/admin/recherches` `MATOMO_TOKEN` (le jeton d'un compte Matomo qui n'a que l'accès « view » au site), et pour réserver `/admin` à des comptes `BETTER_AUTH_SECRET` (32 caractères au moins, par exemple `openssl rand -base64 48`) et `BETTER_AUTH_URL` (l'adresse publique du site). Sans ces deux variables, `/admin` est ouverte à tous ; avec une seule, elle répond 503. Les comptes se créent sur le serveur, jamais depuis le site : `scalingo run node dist/jobs/admin-account.mjs ajouter <adresse>` affiche un mot de passe une seule fois ; à la première connexion, la page fait activer la double authentification (application TOTP, codes de secours). `reinitialiser <adresse>` donne un nouveau mot de passe et fait refaire la double authentification (téléphone perdu), `retirer <adresse>` supprime le compte, `lister` montre les comptes. Formation : `worker: 0`.
3. Sur l'app de l'assistant : `TCHAP_HOMESERVER_URL`, `TCHAP_ACCESS_TOKEN`, `TCHAP_ADMIN_IDS`, `TCHAP_MODERATOR_IDS`, `DATABASE_READONLY_URL` (l'URL de la base du site avec l'utilisateur ci-dessus), `BOT_API_URL` (l'adresse publique du site), `BOT_API_TOKEN` (le même que sur le site), `BOT_CRYPTO_PASSPHRASE` (seulement ici, jamais sur le site), `ALBERT_API_KEY`, au besoin `BOT_CHAT_MODEL`, et pour l'audience `BOT_MATOMO_URL` (l'adresse de l'instance, la même que `NEXT_PUBLIC_MATOMO_URL`), `BOT_MATOMO_SITE_ID` et `BOT_MATOMO_TOKEN` (le jeton d'un compte Matomo qui n'a que l'accès « view » au site). Formation : `web: 0`, `worker: 1`.
4. Inviter l'assistant dans le salon des signalements et dans chaque salon où il doit répondre, puis accepter chaque demande avec ✅. Une installation qui a encore `TCHAP_BOT_ROOM_IDS` : après un démarrage qui écrit `bot.room-allowed` avec `"by":"TCHAP_BOT_ROOM_IDS"` pour chaque salon, supprimer la variable.

Le `postdeploy` et le cron `ingest` passent par `scripts/with-database.sh` : sans `DATABASE_URL`, ils écrivent une ligne `DATABASE_URL absente : « … » n'est pas lancé.` et sortent en succès.

**Ordre de déploiement.** Les deux apps se déploient en même temps depuis `main`, et seules les migrations du site créent les tables. Le worker peut donc démarrer avant elles. Quand une lecture du démarrage tombe sur une table absente (code Postgres `42P01`), il écrit `{"event":"bot.waiting-for-schema","relation":"<table>","retryInMs":<délai>}` et réessaie, de 5 s en doublant jusqu'à 60 s, jusqu'à ce que la migration passe. `SIGTERM` ou `SIGINT` l'arrête pendant l'attente. Toute autre erreur de la base, un droit manquant par exemple, donne toujours `bot.failed` aussitôt. Un `GRANT` oublié sur une table neuve ne se résout pas en attendant : il faut le lancer.

Quand un dépôt remet en ligne une page masquée, son texte ayant changé, le job `ingest` le dit dans le salon `TCHAP_ROOM_ID` avec le même compte : « Cahier <id>, page <n> : une nouvelle version au texte modifié est arrivée, la page masquée est de nouveau en ligne. Vérifiez-la. » Le message porte la page dans la clé `fr.gouv.cahiers-citoyens.report` et le bouton « Masquer la page », pour la remasquer d'un clic. Sans `TCHAP_*`, seule la ligne `ingest.page-unhidden` en garde la trace ; un envoi échoué écrit `ingest.notify-failed` sans faire échouer le job.

Avec `TCHAP_DELIVERY_ROOM_ID` en plus des `TCHAP_*`, le job annonce les étapes de chaque dépôt dans ce salon, avec le même compte : reçu, vérifié (nombre de cahiers), tentative échouée, puis publié (cahiers nouveaux, remplacés, inchangés), refusé (codes d'erreur) ou abandonné. Un dépôt envoyé par `curl` se suit ainsi comme un dépôt posté dans Tchap. La cause d'un échec reste dans les logs et l'alerte : le salon peut compter des membres de Condorcet. Chaque étape part avec un identifiant de transaction tiré du dépôt et de l'étape, pour qu'un job qui reprend un dépôt ne la répète pas. Un envoi échoué écrit `ingest.announce-failed` sans faire échouer le job.

## Déploiement sur Scalingo

Déploiement : `git push scalingo main`, avec le remote `scalingo` ajouté depuis le tableau de bord Scalingo.

- `.buildpacks` fixe le buildpack Node.js officiel de Scalingo.
- `output: "standalone"` dans `next.config.ts`. Le script `build` lance `next build`, puis copie `public/` et `.next/static/` dans `.next/standalone/`.
- `Procfile` : `postdeploy: sh scripts/with-database.sh npm run db:deploy`, où `db:deploy` vaut `npm run db:migrate && npm run db:seed -- --if-empty`, applique les migrations Drizzle à chaque déploiement, une fois le build fait et avant la bascule du trafic, puis charge le référentiel géographique si la base n'en a pas (voir « Remplir la base »). Si les migrations échouent, le déploiement est refusé et l'ancienne version reste en ligne. `drizzle-kit` est donc dans `dependencies`, car Scalingo retire les `devDependencies` après le build. L'addon PostgreSQL fournit `DATABASE_URL` : il doit exister avant le premier déploiement qui contient ce hook. Sans `DATABASE_URL`, le hook ne fait rien et sort en succès.
- `Procfile` : `web: npm start`, qui lance `node .next/standalone/server.js` sur `0.0.0.0:$PORT`.
- `Procfile` : `worker: node dist/jobs/tchap-bot.mjs`, l'assistant Tchap (voir « Assistant Tchap »). Il tourne dans l'app de l'assistant, à 1 conteneur ; l'app du site le garde à 0.

### Mesure d'audience

Le site mesure sa fréquentation avec Matomo. `src/instrumentation-client.ts` charge le traceur avant l'hydratation et compte chaque page : la page d'arrivée, puis chaque navigation côté client (`onRouterTransitionStart`). Il attend que l'adresse change et que le titre de la nouvelle page cesse de bouger (au plus 3 s), car le titre des pages à métadonnées dynamiques arrive en flux. Une ancre de la même page (`#page-3`) ne compte pas. Le traceur ne dépose aucun cookie (`disableCookies`), ce qui exempte la mesure de consentement : le site n'a pas de bandeau.

Deux variables, lues au build car préfixées `NEXT_PUBLIC_` : `NEXT_PUBLIC_MATOMO_URL` (l'adresse de l'instance Matomo) et `NEXT_PUBLIC_MATOMO_SITE_ID`. Sans l'une d'elles, rien n'est chargé ni mesuré : ne les poser que sur l'app de production, pour que la recette et les review apps ne faussent pas les chiffres. Les changer demande un nouveau build.

### Tâches planifiées

Il n'y a pas de Bun sur Scalingo. Les jobs sont donc écrits en TypeScript sous `src/`, puis compilés au build en un seul fichier JavaScript lancé par Node. La fin du script `build` lance `scripts/build-jobs.mjs`, qui appelle esbuild : `src/ingestion/job.ts` et toutes ses dépendances (`src/db`, `drizzle-orm`, `postgres`) sont regroupés dans `dist/jobs/ingest.mjs`. De même, `scripts/load-geography.ts` devient `dist/jobs/load-geography.mjs`, et `src/bot/main.ts` devient `dist/jobs/tchap-bot.mjs`. Le fichier se suffit à lui-même : il tourne sans `node_modules`, donc après le retrait des `devDependencies`. Seule exception, le WebAssembly du chiffrement de l'assistant, que le module lit à côté de lui : `build-jobs.mjs` le copie dans `dist/jobs/pkg/`. `scripts/build-jobs.test.ts` le vérifie en lançant le job compilé depuis un dossier temporaire. `dist/` est ignoré par git.

`cron.json` déclare les tâches au planificateur de Scalingo, qui les lance chacune dans un conteneur à part, avec la même image que l'app. Les heures sont en UTC et l'intervalle minimal est de 10 minutes. Le job `ingest` tourne toutes les heures, en filet de sécurité, derrière `scripts/with-database.sh` : l'app de l'assistant, qui reçoit le même `cron.json` sans `DATABASE_URL`, ne le lance pas : il traite les dépôts de Condorcet (détail dans [la phase 7](docs/ingestion-pipeline/phase-7-ingest-job.md)). D'ordinaire, c'est l'appel de Condorcet après son dépôt qui le lance (ci-dessous).

- `ingest` ou `ingest run` (le cron) : prend un verrou consultatif Postgres (si une autre exécution le tient, il s'arrête), déplace chaque ZIP de `incoming/` vers `deliveries/`, le vérifie puis le publie ou le refuse, relance les dépôts `failed` (3 tentatives au plus) et ceux qu'un job interrompu a laissés en cours, puis vectorise les nouveaux chunks avec Albert. Il écrit enfin le rapport `reports/<nom>.json` de chaque dépôt terminé et lance les alertes (détail dans [la phase 9](docs/ingestion-pipeline/phase-9-monitoring.md)).
- `ingest withdraw <id_cahier> --reason <not_publishable|sensitive_content|source_correction|other>` : retire un cahier du site et de la recherche, puis supprime ses images.

Variables : `DATABASE_URL`, les `S3_*` (avec une clé qui peut lire, écrire et supprimer ; `incoming/`, `deliveries/`, `notebooks/` et `reports/` sont sous `S3_PREFIX`), `ALBERT_API_KEY`, `DELIVERY_NOTIFY_TOKEN` (pour l'app web, jeton de `POST /api/deliveries/notify` et de `POST /api/deliveries/upload-url`, par exemple `openssl rand -hex 32`) et, facultatives, `ALERT_WEBHOOK_URL` (webhook Mattermost, Slack ou Tchap qui reçoit les alertes ; sans elle, elles ne vont qu'à la sortie d'erreur) et `TCHAP_DELIVERY_ROOM_ID` (salon Tchap où annoncer les étapes des dépôts, avec les `TCHAP_*`). Le job écrit une seule ligne JSON sur la sortie standard, par exemple `{"event":"ingest.run","startedAt":…,"finishedAt":…,"locked":false,"deliveries":[{"name":"delivery-2026-11-24-0930.zip","from":"received","to":"applied"}],"duplicates":[],"embedded":24,"errors":[]}`, et ses messages de suivi en texte sur la sortie d'erreur. Le code de sortie vaut 1 si `errors` n'est pas vide.

En local, après `bun run build` :

```bash
DATABASE_URL=… S3_ENDPOINT=… … node dist/jobs/ingest.mjs
```

`POST /api/deliveries/notify` lance le même passage depuis l'app web, sans attendre le cron. Condorcet l'appelle après chaque dépôt avec `Authorization: Bearer <jeton>`, comparé à `DELIVERY_NOTIFY_TOKEN` à temps constant (voir [le protocole](docs/ingestion-protocol.md)). Jeton absent, faux, ou variable non définie : `401` sans corps. Jeton bon : `202 {"status":"accepted"}` tout de suite, puis `runIngestJob(["run"])` (`src/ingestion/ingest-job.ts`, la fonction qu'appelle aussi `dist/jobs/ingest.mjs`) tourne après la réponse, avec `after()`. Le corps est ignoré. Un appel moins de 30 s après le dernier passage lancé par ce conteneur, par cette route ou par `POST /api/bot/deliveries/notify`, répond `202` sans en lancer d'autre ; si le cron tient le verrou, le passage lancé s'arrête aussitôt, et le dépôt attend le passage horaire suivant. La ligne JSON du passage va dans les logs de l'app web. Pour l'essayer en local, contre un dossier qui tient lieu de bucket :

```bash
DELIVERY_NOTIFY_TOKEN=jeton-local LOCAL_BUCKET_DIR=$PWD/data/bucket DATABASE_URL=postgres://localhost:5432/cahiers npm start
curl -X POST http://localhost:3000/api/deliveries/notify -H "Authorization: Bearer jeton-local"
```

`POST /api/deliveries/upload-url` donne à Condorcet de quoi déposer sans clé S3, avec le même jeton. Le nom du dépôt vient de l'heure de la demande (`deliveryFileName`). Si `incoming/<nom>` ou `deliveries/<nom>` existe déjà, la route répond `409` avec `Retry-After: 60` : un dépôt par minute au plus. Sinon, `200` hors cache avec `delivery`, `upload_url` (PUT signé vers `incoming/<nom>`, 15 min), `report_url` (GET signé de `reports/<nom>.json`, 7 jours, le maximum de SigV4) et `expires_at` (fin de validité de `upload_url`). Le PUT signé n'exige ni `Content-Type` ni somme de contrôle : `curl -T fichier "$URL"` suffit. Les URL sont signées avec la clé `S3_*` de l'app web, qui doit donc pouvoir lire les objets (vérification d'existence), écrire dans `incoming/` et lire `reports/`. Avec `LOCAL_BUCKET_DIR`, la route répond `503` : signer une URL n'a de sens que pour un vrai bucket. Pour l'essayer en local, il faut donc un stockage compatible S3, par exemple un serveur MinIO (son image Docker Hub `minio/minio` n'est plus publiée ; le binaire `minio` suffit) :

```bash
MINIO_ROOT_USER=local-user MINIO_ROOT_PASSWORD=local-password minio server /tmp/minio-data --address 127.0.0.1:9000
# créer le bucket `cahiers` (console MinIO, `mc mb` ou le SDK), puis :
S3_ENDPOINT=http://localhost:9000 S3_REGION=us-east-1 S3_BUCKET=cahiers S3_PREFIX=test/ \
  S3_ACCESS_KEY_ID=local-user S3_SECRET_ACCESS_KEY=local-password \
  DELIVERY_NOTIFY_TOKEN=jeton-local DATABASE_URL=postgres://localhost:5432/cahiers npm start
curl -s -X POST http://localhost:3000/api/deliveries/upload-url -H "Authorization: Bearer jeton-local"
curl -T delivery.zip "<upload_url de la réponse>"
```

`LOCAL_BUCKET_DIR`, s'il est défini, remplace aussi le bucket S3 pour `dist/jobs/ingest.mjs`, comme pour les images servies par le site. Ne jamais le définir sur Scalingo.

`GET /api/health` donne la date du dernier passage du job et le nombre de dépôts en attente ; `status` passe à `degraded` après 75 min sans passage.

Sur Scalingo, un retrait se lance en one-off : `scalingo run node dist/jobs/ingest.mjs withdraw <id_cahier> --reason sensitive_content`.

### Installation par npm

Le buildpack officiel ne connaît pas Bun. Comme il ne trouve aucun lockfile qu'il sait lire, il installe les dépendances avec `npm install`. C'est pour ça que les scripts de `package.json` n'appellent jamais `bun` directement.
