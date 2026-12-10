# Assistant Tchap : appareil de chiffrement

L'assistant a son propre appareil Matrix, celui de son jeton d'accès, qui publie ses clés de chiffrement au premier lot de `/sync` et les garde d'un redémarrage à l'autre. Dans Tchap, la session de l'assistant apparaît dans la liste de ses sessions, avec ses clés publiées. Il ne lit ni n'écrit encore dans un salon chiffré : les salons non chiffrés marchent comme avant. Pas d'interface web : la vérification passe par les lignes JSON du `worker`, par `bot_state` et par Tchap, après fusion.

## Sub-features

- `bot-device-keys` : au premier démarrage d'un appareil, l'assistant appelle `POST /_matrix/client/v3/keys/upload` (clés d'identité `curve25519` et `ed25519` de l'appareil, clés à usage unique) puis `POST /_matrix/client/v3/keys/query`. La ligne `{"event":"bot.started",…}` porte `user`, `device` (le `device_id` de `/whoami`), `identityKey` et `restored: false`. Une requête refusée écrit `bot.crypto-request-failed` (`request`, `error`, sans jeton) et repart au lot suivant ; le cycle continue.
- `bot-device-state` : après chaque lot, un seul `PUT /api/bot/crypto-state` (`{"token","deviceId","store"}`) écrit dans `bot_state` les lignes `sync.next_batch`, `crypto.device_id` et `crypto.store` (base64). Sans `deviceId` ou `store`, la route répond `400` et ne touche pas la base. L'ancienne route `/api/bot/sync-token` n'existe plus (`404`).
- `bot-device-restart` : après un redémarrage ou un redéploiement, `bot.started` porte la même `identityKey` et `restored: true`, et l'assistant ne republie pas ses clés (pas de nouveau `/keys/upload` d'identité). Il reprend au jeton gardé, sans répondre à l'historique.
- `bot-device-changed` : avec un nouveau jeton d'accès (donc un autre `device_id`), `{"event":"bot.device-changed","previous":"<ancien>","current":"<nouveau>"}`, puis `bot.started` avec `restored: false` et une nouvelle `identityKey`. Le jeton de synchronisation est gardé.
- `bot-device-passphrase` : sans `BOT_CRYPTO_PASSPHRASE`, `{"event":"bot.unconfigured","missing":["BOT_CRYPTO_PASSPHRASE"]}` et sortie en échec. Avec une autre phrase que celle de l'instantané : `{"event":"bot.failed","error":"An object failed to be decrypted while unpickling"}`. La valeur de `crypto.store` ne contient pas la clé d'identité en clair.

## How to get to it (user POV)

- En production, après fusion : relire les journaux de l'app de l'assistant au déploiement, puis la liste des sessions du compte de l'assistant dans Tchap (paramètres du compte, « Sessions »).
- En local : lancer `dist/jobs/tchap-bot.mjs` comme dans README, « Assistant Tchap », avec `BOT_CRYPTO_PASSPHRASE`, contre un compte de recette.

## Driving it with agent-browser

Pas de page : agent-browser ne sert pas ici.

- **Clés publiées.** Premier démarrage (lignes `crypto.*` absentes de `bot_state`) : lire `bot.started` (`restored: false`, `identityKey`). Dans Tchap, la session `device` du compte de l'assistant apparaît. `curl -H "Authorization: Bearer <jeton d'un autre compte>" -X POST <serveur>/_matrix/client/v3/keys/query -d '{"device_keys":{"<compte de l'assistant>":[]}}'` renvoie l'appareil avec `keys["curve25519:<device>"]` égal à `identityKey`.
- **Instantané en base.** `select key, length(value), updated_at from bot_state order by key;` : trois lignes, `crypto.device_id` égal à `device`, `crypto.store` de quelques dizaines de Ko, les trois `updated_at` identiques après chaque lot.
- **Redémarrage.** Redémarrer le conteneur (`worker`) : `bot.started` repart avec la même `identityKey` et `restored: true`. Mentionner l'assistant dans un salon non chiffré : il répond comme avant.
- **Phrase.** Relancer en local avec une autre `BOT_CRYPTO_PASSPHRASE` : `bot.failed`, `An object failed to be decrypted while unpickling`.

## Gotchas

- Tchap ne se teste qu'en production, après fusion : aucun serveur Matrix de recette n'est branché en local. Les tests (`src/bot/crypto-device.test.ts`, `src/bot/bot-job.test.ts`) font tourner le vrai `OlmMachine` contre un faux serveur.
- Changer `BOT_CRYPTO_PASSPHRASE` rend l'instantané illisible : l'assistant sort en `bot.failed` au démarrage. Pour repartir, créer un nouveau jeton d'accès (`TCHAP_ACCESS_TOKEN`), donc un nouvel appareil : l'assistant écarte l'ancien instantané (`bot.device-changed`). Effacer seulement l'instantané ne suffit pas : un appareil neuf sous le même `device_id` publierait des clés à usage unique aux mêmes identifiants que les anciennes, que le serveur refuse.
- Un nouveau jeton d'accès crée un nouvel appareil : supprimer l'ancien dans les sessions du compte, sinon il reste « non vérifié » dans Tchap.
- Le WebAssembly est lu dans `dist/jobs/pkg/` à côté de `tchap-bot.mjs` : copier `tchap-bot.mjs` seul ailleurs donne `ENOENT … matrix_sdk_crypto_wasm_bg.wasm` au premier lot.
