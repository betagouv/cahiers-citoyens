# Assistant Tchap : dépôt de cahiers

Un modérateur (compte de `TCHAP_MODERATOR_IDS`) envoie un fichier `.zip` dans un salon autorisé (voir `bot-room-approval.md`). L'assistant pose 👀 sur le fichier, le télécharge depuis Tchap, demande au site les URL signées du dépôt de la minute (`POST /api/bot/deliveries`), dépose le ZIP dans `incoming/` par le PUT signé, puis lance l'ingestion (`POST /api/bot/deliveries/notify`). Il répond dans le fil du fichier, puis y poste le rapport du dépôt dès que le job l'a écrit. Pas d'interface web : la vérification passe par Tchap, avec un vrai bucket S3 derrière le site.

## Sub-features

- `bot-delivery-received` : un ZIP d'un modérateur reçoit dans son fil un message mis en page : `Merci <prénom>, dépôt bien reçu.`, une liste `Fichier : <nom du fichier>` et `Enregistré sous : delivery-AAAA-MM-JJ-HHMM.zip` (en gras), puis `Je publie le rapport ici dès qu’il est prêt, d’ici quelques minutes.` Le prénom est le premier mot du nom affiché Tchap (`Camille Martin [DINUM]` donne `Camille`) ; s'il ne se lit pas, `Merci, dépôt bien reçu.` et une ligne `bot.lookup-failed`. Le ZIP apparaît dans `incoming/` sous ce nom, puis passe dans `deliveries/`. La ligne `bot_audit` porte `tool = 'delivery'`, `outcome = 'received'` et, dans `params`, `eventId`, `filename` et `delivery`.
- `bot-delivery-applied` : quelques minutes plus tard, dans le même fil : `✅ <delivery> est publié. Cahiers :` (nom du dépôt en gras), puis la liste `Nouveaux : <n>`, `Remplacés : <n>`, `Inchangés : <n>`, chiffres en gras. Une seconde ligne `bot_audit` porte `outcome = 'applied'`.
- `bot-delivery-rejected` : un ZIP défectueux donne `❌ <delivery> est refusé, rien n’est publié.`, puis `<n> erreur(s) :` et une liste à puces, un élément par erreur (`<cahier>, page <n> : <message>`, 150 caractères au plus), 20 au plus, puis `… et <k> autre(s).` Chaque valeur venue du ZIP est échappée : un nom de fichier ou une erreur comme `<b>x</b>*y*.zip` s'affiche tel quel, ni gras ni italique. `outcome = 'rejected'`.
- `bot-delivery-failed-report` : un dépôt que le job n'a pas pu traiter donne `⚠️ <delivery> n’a pas pu être traité de notre côté.` puis `L’équipe est prévenue, vous n’avez rien à renvoyer.` `outcome = 'failed'`.
- `bot-delivery-no-report` : sans rapport 75 min après la réception, `Toujours pas de rapport pour <delivery> après 75 min.` puis `L’équipe est prévenue par les alertes de l’ingestion.` `outcome = 'no-report'`.
- `bot-delivery-taken` : deux ZIP dans la même minute : le second reçoit `Un dépôt vient déjà d’être reçu cette minute.` puis `Renvoyez le fichier dans une minute.` et une ligne `{"event":"bot.delivery-failed","step":"offer",…}`. `outcome = 'taken'`.
- `bot-delivery-not-moderator` : un ZIP d'un autre compte reçoit `Désolé, seul un modérateur peut déposer des cahiers.` (ligne `bot_audit` `tool = 'mention'`). Rien n'est déposé.
- `bot-delivery-not-zip` : un autre fichier (`.pdf`, `.txt`) est ignoré, sans 👀 ni réponse. L'extension compte sans tenir compte de la casse (`.ZIP` passe).
- `bot-delivery-error` : site injoignable, `LOCAL_BUCKET_DIR` sur le site (`503`), ou envoi refusé par le stockage : `Je n’ai pas pu déposer ce fichier.` puis la raison (`Je n’arrive pas à le télécharger depuis Tchap.`, `Je n’arrive pas à le déchiffrer.`, `Le site ne me donne pas de lien d’envoi.` ou `L’envoi vers le stockage a échoué.`), sans URL ni jeton, et une ligne `bot.delivery-failed` avec l'étape (`download`, `decrypt`, `offer` ou `upload`).
- `bot-delivery-encrypted` : dans un salon chiffré, le ZIP arrive chiffré (`file` au lieu de `url` dans le `m.file`) : l'assistant télécharge le chiffré par la même route de médias, vérifie son empreinte SHA-256 (`hashes.sha256`) avant tout, le déchiffre (AES-256-CTR, clé JWK `A256CTR`, `v2`) et dépose le ZIP en clair, puis suit le même parcours qu'en clair (`bot-delivery-received`, puis le rapport), réponses chiffrées. Une empreinte différente, une autre version que `v2`, une clé ou un IV invalides donnent `Je n’ai pas pu déposer ce fichier.` puis `Je n’arrive pas à le déchiffrer.`, une ligne `{"event":"bot.delivery-failed","step":"decrypt","error":"<raison>"}` (par exemple `empreinte SHA-256 différente`) et `outcome = 'failed'`, sans demander de lien au site. Ni la clé ni le contenu n'apparaissent dans les journaux ou `bot_audit`.
- `bot-delivery-help` : une mention seule reçoit l'aide, dont la liste cite le dépôt d'un fichier .zip.
- `bot-delivery-format` : chaque message fixe porte `format: "org.matrix.custom.html"`, un `formatted_body` (paragraphes, listes, gras) et un `body` en texte brut sans balise, et `"m.mentions": {}`.
- `bot-delivery-question` : une mention qui annonce un ZIP (« je t'envoie un zip ») ou demande comment déposer reçoit une réponse de l'assistant qui explique d'envoyer le fichier .zip directement dans le salon, jamais « je ne peux pas recevoir de fichiers ZIP ».

## How to get to it (user POV)

Dans Tchap, avec un compte modérateur, joindre un fichier `.zip` dans un salon autorisé (trombone, puis le fichier).

## Driving it with agent-browser

Pas de page : agent-browser ne sert pas ici.

- **Prérequis.** Le site doit signer des URL vers un vrai bucket compatible S3 (README, `POST /api/deliveries/upload-url`, par exemple MinIO en local) avec `BOT_API_TOKEN`, et l'assistant doit tourner avec le même jeton et `BOT_API_URL` vers ce site (README, « Assistant Tchap »). Avec `LOCAL_BUCKET_DIR`, seul `bot-delivery-error` se vérifie.
- **Faux dépôts.** `bun scripts/fake-data/deliver.ts --count 5 --seed 7 --out data/deliveries` donne un dépôt sain ; `bun scripts/fake-data/deliver.ts --count 5 --seed 7 --defect missing-image --defect invalid-json --out data/deliveries-ko` un dépôt refusé. Seules des données fictives.
- **Dépôt sain.** Envoyer le premier ZIP : lire la réponse `Merci <prénom>, dépôt bien reçu.`, puis, après le passage du job, `✅ … est publié. Cahiers :` avec `Nouveaux : 5`, `Remplacés : 0`, `Inchangés : 0`. Les cahiers sortent dans `/notebooks`. Renvoyer le même ZIP une minute plus tard : `Nouveaux : 0`, `Remplacés : 0`, `Inchangés : 5`.
- **Dépôt refusé.** Envoyer le second ZIP : `❌ … est refusé, rien n’est publié.`, `<n> erreur(s) :`, avec au moins une puce pour l'image manquante et une pour le JSON tronqué, chacune préfixée du cahier visé. Aucun cahier nouveau dans `/notebooks`.
- **Salon chiffré.** Dans un salon privé de Tchap (chiffré d'office) où un admin a accepté l'assistant, envoyer le ZIP refusé : 👀, `Merci <prénom>, dépôt bien reçu.`, puis `❌ … est refusé, rien n’est publié.`, lisibles sans avertissement de déchiffrement. Le ZIP dans `incoming/` (puis `deliveries/`) s'ouvre avec `unzip -l` : c'est le clair, pas le chiffré. Aucune ligne `bot.delivery-failed` ni `bot.decrypt-failed`.
- **Même minute.** Envoyer deux ZIP coup sur coup : le second reçoit le message `bot-delivery-taken`.
- **Contrôles.** Envoyer le ZIP depuis un compte non modérateur, puis un `.pdf` depuis le compte modérateur. Lire les lignes `bot_audit` où `tool = 'delivery'`, et la sortie d'erreur de l'assistant : aucune URL signée ni jeton n'y figure.
- **Routes.** `curl -s -o /dev/null -w "%{http_code}\n" -X POST "$NOTEBOOKS_BASE_URL/api/bot/deliveries"` : `401` sans jeton (`503` si le site n'a pas de `BOT_API_TOKEN`). Avec `-H "Authorization: Bearer $BOT_API_TOKEN"` : la même réponse que `/api/deliveries/upload-url`. `POST /api/bot/deliveries/notify` avec le jeton : `202 {"status":"accepted"}`.

## Gotchas

- Pendant un redéploiement, l'ancien et le nouveau worker tournent ensemble environ deux minutes et partagent le jeton de `/sync` : un ZIP posté à ce moment peut être lu par l'ancienne version et ignoré. Attendre la fin du déploiement avant de tester.
- Avec `TCHAP_DELIVERY_ROOM_ID` égal au salon du dépôt, le modérateur voit deux suites de messages : les étapes du job (`ingest-steps` dans `ingestion.md`) et les réponses de l'assistant dans le fil du fichier.
- La liste des rapports attendus vit en mémoire : après un redémarrage de l'assistant, le rapport d'un dépôt déjà reçu n'est pas posté. Le lire alors dans `reports/` ou par `bot_audit`.
- L'assistant relit les rapports après chaque lot de `/sync`, soit toutes les 30 s environ quand le salon est calme.
- Les deux routes de notification (Condorcet et l'assistant) partagent une limite de 30 s par conteneur : un dépôt arrivé juste après un autre attend le passage en cours ou le cron horaire, d'où le délai de 75 min.
- Un fichier chiffré ne se fabrique pas à la main pour tester un refus : Tchap chiffre lui-même. Le parcours de bout en bout (chiffré comme Element, faux serveur de médias, chiffré altéré) tourne dans `src/bot/bot-job-encrypted-file.test.ts`, avec un vrai `OlmMachine` pour Alice.
