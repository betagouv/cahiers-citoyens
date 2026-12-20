# Assistant Tchap : entrée dans un salon avec l'accord d'un admin

Invité dans un salon qui n'est pas dans `bot_rooms`, l'assistant écrit en privé à chaque compte de `TCHAP_ADMIN_IDS`, dans une conversation chiffrée : qui l'invite, le nom du salon, le nombre de membres, s'il est chiffré, avec deux réactions sous le message, ✅ et ❌. Un admin clique : ✅, l'assistant rejoint le salon, l'inscrit et confirme dans le fil de la demande ; ❌, il refuse l'invitation et le confirme. Dans la même conversation, l'admin parle à l'assistant sans le mentionner. Exclu, banni ou sorti d'un salon, il le retire de la liste. Pas d'interface web : la vérification passe par Tchap, par les lignes JSON du `worker` et par `bot_rooms` et `bot_room_requests`.

## Sub-features

- `bot-room-prompt` : une invitation vers un salon hors liste envoie à chaque admin, dans le salon privé trouvé dans `m.direct` ou créé (`POST /_matrix/client/v3/createRoom` avec `is_direct`, preset `trusted_private_chat`, `m.room.encryption` dans `initial_state`, puis `PUT …/user/<compte>/account_data/m.direct`), le message `On m’invite dans un salon. Je le rejoins ?`, suivi des lignes `Salon : « <nom> »` (ou `sans nom (<salon>)`), `Invité par : <nom> (<compte>)` (ou le compte seul), `Membres : <n>` (ou `inconnu`), `Chiffré : oui|non` et `✅ pour accepter, ❌ pour refuser.` ; le message porte la clé `fr.gouv.cahiers-citoyens.room-request`. `bot_room_requests` reçoit une ligne `pending`. Une seconde invitation au même salon encore en attente n'envoie rien.
- `bot-room-accept` : ✅ d'un admin. L'assistant rejoint le salon, écrit `bot.room-allowed` (`room`, `by`), inscrit le salon dans `bot_rooms` avec un `mac` de 44 caractères, passe la demande à `accepted` et répond dans le fil de la demande `C’est fait : j’ai rejoint le salon « <nom> ».` Le salon compte dès le lot suivant, sans redémarrage : une mention y reçoit sa réponse.
- `bot-room-refuse` : ❌ d'un admin. L'assistant refuse l'invitation, passe la demande à `refused` et répond `C’est noté : j’ai refusé l’invitation dans le salon « <nom> ».`
- `bot-room-expired` : si l'invitation a disparu avant le clic (invitation retirée), `L’invitation dans le salon « <nom> » n’existe plus. Je n’ai rien fait.` et la demande passe à `expired`. Un second clic sur une demande tranchée répond `Cette invitation a déjà été acceptée.` (ou `refusée.`, ou `Cette invitation n’existe plus.`).
- `bot-room-admin-channel` : dans la conversation privée, un message d'un compte de `TCHAP_ADMIN_IDS`, sans mention, reçoit la même réponse qu'une mention dans un salon autorisé (👀, puis la réponse chiffrée), mais dans la conversation, hors fil ; un message posté dans un fil déjà ouvert, comme celui d'une demande, reçoit sa réponse dans ce fil. Une question hors fil passe au modèle les derniers messages de la conversation, sans ceux des fils ni les modifications (`GET /messages`, illisible : `bot.lookup-failed` et la question seule) : aide pour « Bonjour », réponse du modèle pour une question si l'admin est aussi dans `TCHAP_MODERATOR_IDS`, sinon `not-a-moderator-ask`. Tout autre compte y est ignoré, même avec une mention. Un admin qui écrit dans un autre salon hors liste reste ignoré. La conversation n'entre pas dans `bot_rooms`. Au démarrage, la liste `m.direct` est relue sans rien créer ; illisible, elle écrit `bot.lookup-failed` et le worker démarre.
- `bot-room-not-admin` : la réaction ✅ ou ❌ d'un compte hors de `TCHAP_ADMIN_IDS` est ignorée, sans réponse ni écriture.
- `bot-room-removed` : exclu, banni ou sorti d'un salon autorisé, l'assistant écrit `bot.room-removed` et la ligne disparaît de `bot_rooms`.
- `bot-room-seal` : une ligne de `bot_rooms` au `mac` faux ou écrite à la main est ignorée au démarrage, avec `{"event":"bot.room-seal-invalid","room":"<salon>"}`.
- `bot-room-env` : au démarrage, chaque salon de `TCHAP_BOT_ROOM_IDS` absent de `bot_rooms` y entre (`bot.room-allowed`, `"by":"TCHAP_BOT_ROOM_IDS"`) ; au démarrage suivant, aucune ligne de ce type. Sans `TCHAP_ADMIN_IDS`, une invitation hors liste est ignorée et le worker démarre.

## How to get to it (user POV)

- En production, après fusion : depuis un compte de recette, inviter le compte de l'assistant dans un salon. Un compte de `TCHAP_ADMIN_IDS` reçoit la demande dans une conversation privée avec l'assistant.
- En local : lancer le site et `dist/jobs/tchap-bot.mjs` comme dans README, « Assistant Tchap », avec `TCHAP_ADMIN_IDS`, contre un compte de recette ou un faux serveur Matrix.

## Driving it with agent-browser

Pas de page : agent-browser ne sert pas ici.

- **Routes du site.** Les écritures du worker passent par `PUT` et `DELETE /api/bot/rooms/allowed` et `PUT /api/bot/rooms/requests` (`src/lib/bot-api/contract.ts`, `room-store.ts`) : `503` sans `BOT_API_TOKEN` sur le site, `401` pour un autre jeton, `400` pour un corps invalide, `409` pour une époque dépassée, `204` sinon, y compris pour retirer un salon déjà absent. En local : `curl -s -o /dev/null -w '%{http_code}' -X PUT -H "Authorization: Bearer $BOT_API_TOKEN" -H content-type:application/json -d '{}' "$NOTEBOOKS_BASE_URL/api/bot/rooms/requests"` donne `400`. Ne pas appeler `POST /api/bot/epoch` sur une base qu'un worker utilise : il le remplace.

- **Demande.** Inviter l'assistant dans un salon de recette. Dans Tchap, côté admin, la conversation privée avec l'assistant affiche la demande, lisible, sans avertissement « impossible de déchiffrer », avec ✅ et ❌ dessous. `select room_id, inviter, status from bot_room_requests;` donne `pending`.
- **Accord.** Cliquer ✅. L'assistant apparaît membre du salon, la confirmation arrive dans le fil de la demande. `select room_id, approved_by, length(mac) from bot_rooms;` donne l'admin et `44`. Mentionner l'assistant dans le salon : il répond.
- **Refus.** Nouveau salon, nouvelle invitation, ❌ : l'invitation disparaît de la liste de l'assistant, la confirmation arrive, `status` vaut `refused`.
- **Canal de l'admin.** Dans la conversation privée, écrire « Bonjour » sans mentionner l'assistant : 👀 puis l'aide, lisible, dans la conversation, sans fil. Poser une question, puis une relance qui y renvoie (« et en Bretagne ? ») : chaque réponse arrive hors fil, et la relance est comprise. Répondre dans le fil d'une demande : la réponse arrive dans ce fil. Mentionner l'assistant dans un salon hors liste depuis le compte admin : rien. `select room_id from bot_rooms;` ne contient pas la conversation.
- **Autre compte.** Depuis un compte hors de `TCHAP_ADMIN_IDS` invité dans la conversation, cliquer ✅ : rien ne se passe.
- **Redémarrage.** Inviter l'assistant, redémarrer le `worker` avant de cliquer, puis cliquer ✅ : il rejoint le salon comme sans redémarrage.
- **Sceau.** `update bot_rooms set mac = 'AAAA' where room_id = '<salon>';` puis redémarrer : `bot.room-seal-invalid` pour ce salon, et l'assistant n'y répond plus. Le réinviter pour qu'un admin l'accepte de nouveau.
- **Tables absentes.** Sur une base jetable sans migration, lancer le bundle : `bot.waiting-for-schema` toutes les 5 à 60 s, sans `bot.failed`. Appliquer les migrations : le worker démarre (`bot.started`). `kill -TERM <pid>` pendant l'attente l'arrête aussitôt, en code 0.
- **Sans Tchap.** Le site standalone sur une base jetable, un faux serveur Matrix qui sert `/whoami`, `/keys/*` et un `/sync` avec `rooms.invite`, puis le bundle : `bot.room-allowed` pour `TCHAP_BOT_ROOM_IDS`, rien au second démarrage, `bot.room-seal-invalid` pour une ligne insérée à la main, et sans `TCHAP_ADMIN_IDS`, aucun `createRoom` pour l'invitation.

## Gotchas

- La décision se lit dans le message de l'assistant, pas en base : seul compte un message de son propre compte qui porte la clé `fr.gouv.cahiers-citoyens.room-request`. Supprimer la ligne de `bot_room_requests` ne bloque pas un clic.
- Le lecteur en lecture seule doit lire `bot_rooms` et `bot_room_requests` (`GRANT SELECT`, README, « Mise en place de l'assistant ») : sans ce droit, `bot.failed` au démarrage.
- Une table encore absente (migration du site pas passée, code Postgres `42P01`) ne fait pas échouer le démarrage : `{"event":"bot.waiting-for-schema","relation":"bot_rooms","retryInMs":5000}`, puis de nouveaux essais jusqu'à 60 s d'écart, et `bot.started` une fois la table créée. Testé par `src/bot/bot-job-schema.test.ts` (erreur du pilote sous celle de Drizzle) ; non exercé contre un vrai Postgres.
- Changer `BOT_CRYPTO_PASSPHRASE` invalide tous les sceaux : chaque salon est à réaccepter, sauf ceux encore listés dans `TCHAP_BOT_ROOM_IDS`.
- `Membres : inconnu` veut dire que le serveur ne sert pas `GET /_matrix/client/v1/room_summary/<salon>`.
- Tchap peut refuser la création d'une conversation privée selon ses règles d'accès : `bot.room-request-failed` avec l'erreur. Non exercé contre Tchap.
- Les tests de bout en bout avec un vrai `OlmMachine` sont dans `src/bot/bot-job-room-approval.test.ts` : Alice déchiffre la demande, l'assistant redémarre, Alice clique, puis lit la confirmation. `src/bot/bot-job-admin-room.test.ts` : Alice écrit sans mention dans la conversation privée et lit la réponse chiffrée ; un autre compte y est ignoré.
- Le canal de l'admin n'est que la conversation que donne `m.direct` (chiffrée, l'admin présent ou invité). Une conversation que l'admin ouvre lui-même avec l'assistant est une invitation comme une autre, soumise à l'accord.
