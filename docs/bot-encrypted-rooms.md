# Doli dans les salons chiffrés

Note de conception du chantier. Elle fixe les choix et découpe le travail en PR qui se vérifient une par une.

## Le problème

Doli lit `/sync` et écrit dans les salons par des appels HTTP directs, sans SDK Matrix. Dans un salon chiffré, Doli ne voit que des événements `m.room.encrypted`, qu'il ignore. Les fichiers chiffrés (`file` au lieu de `url`) sont ignorés aussi. Or les salons privés de Tchap sont chiffrés par défaut : un modérateur doit aujourd'hui créer un salon non chiffré pour parler à Doli.

## Ce qu'il faut pour chiffrer

Un client Matrix qui chiffre possède un appareil (`device_id`) et ses clés :

- une clé d'identité et des clés à usage unique, publiées sur le serveur ;
- des sessions Olm avec les appareils des autres membres, qui transportent les clés de salon ;
- des sessions Megolm, une par salon et par expéditeur, qui chiffrent les messages.

Ces clés ne vivent que chez le client. Une clé de salon arrive une seule fois, par un message `to_device` livré dans `/sync`. Si Doli la perd, les messages qu'elle chiffre restent illisibles pour lui.

## Choix

### Bibliothèque : `@matrix-org/matrix-sdk-crypto-wasm`

C'est le cœur de chiffrement de matrix-rust-sdk, compilé en WebAssembly, celui qu'utilise Element Web. Il fournit `OlmMachine` : on lui passe ce que renvoie `/sync`, il rend les requêtes à envoyer (publication et recherche de clés, messages `to_device`) et chiffre ou déchiffre les événements. Doli garde son propre client HTTP.

Écartée : `@matrix-org/matrix-sdk-crypto-nodejs`. Son `postinstall` télécharge un binaire natif depuis GitHub au déploiement, bloqué par défaut sous Bun, et la version publiée suit le cœur Rust avec retard.

Écarté : passer à un SDK complet (`matrix-js-sdk`, `matrix-bot-sdk`). Il remplacerait toute la couche Matrix de Doli, testée et à la forme de ses besoins.

### Persistance : un instantané chiffré en base, écrit par l'API

Le disque du worker ne survit pas à un redémarrage, et Doli n'écrit en base qu'à travers `/api/bot/*`.

Sous Node, le stockage de `OlmMachine` passe par IndexedDB, que fournit `fake-indexeddb` en mémoire. Après chaque lot de `/sync`, Doli sérialise le contenu d'IndexedDB et l'envoie à l'API avec le jeton `next_batch`, dans une seule requête. L'API écrit les deux dans `bot_state` dans une seule transaction. Au démarrage, Doli relit l'instantané et rouvre `OlmMachine` dessus.

Le jeton n'avance donc jamais sans les clés reçues dans le même lot. Si Doli s'arrête avant l'écriture, il rejoue le lot avec l'instantané précédent.

Les valeurs du stockage sont chiffrées par `OlmMachine` avec une phrase secrète, `BOT_CRYPTO_PASSPHRASE`. Cette variable n'existe que dans l'application du worker, pas dans celle du site. Ni la base ni le site ne peuvent donc lire les clés de Doli : l'API stocke un bloc opaque.

L'instantané est lié au `device_id` du jeton d'accès de Doli (`/whoami`). Un nouveau jeton donne un nouvel appareil : Doli repart alors d'un stockage vide, et l'ancien appareil est à supprimer dans Tchap. C'est aussi la seule façon de repartir quand l'instantané ne s'ouvre plus (phrase secrète changée) : sous le même `device_id`, un stockage vide publierait des clés à usage unique aux identifiants déjà pris, que le serveur refuse.

### Déchiffrement : à la lecture, avant l'analyse

`OlmMachine` déchiffre un événement `m.room.encrypted` et rend l'événement entier en clair (type, contenu, relation de fil comprise). Doli le fait dans ses trois lectures d'événements, avant de les analyser : le code de décision (`decide.ts` et les traitements) ne voit que du clair et ne change pas.

- `/sync` : l'appareil reçoit d'abord `to_device`, `device_lists` et les compteurs du lot, puis chaque événement chiffré des salons rejoints est remplacé par son clair, à sa place dans la chronologie (`src/bot/decrypt-timelines.ts`). La clé d'un salon arrive souvent dans le même lot que le premier message.
- `fetchEvent` et `fetchThread` passent chaque événement relu par le même appareil.

Ces lectures n'existent qu'une fois l'appareil ouvert : `openDevice` les rend avec lui (`MatrixReads`). Un événement illisible (clé jamais reçue, contenu malformé) écrit une ligne `bot.decrypt-failed` avec le salon, l'identifiant de l'événement et le code d'erreur, jamais le contenu, puis il est écarté ; une racine de fil illisible fait échouer sa relecture comme un événement introuvable. Le cycle continue.

Doli ne vérifie pas les appareils des membres (`TrustRequirement.Untrusted`) : l'expéditeur reste celui qu'affirme le serveur, comme dans un salon en clair.

### Un seul worker écrit l'état

Au redémarrage d'une app Scalingo, l'ancien conteneur et le nouveau tournent ensemble une quarantaine de secondes. Les deux synchronisent et écrivent leur instantané : le dernier écrit l'emporte et peut effacer des clés de salon que l'autre a reçues, et que le serveur ne renverra plus.

Doli prend donc une génération (`worker.epoch` dans `bot_state`, un entier) à chaque démarrage, par `POST /api/bot/epoch`, qui l'augmente de 1 en une requête et la rend. Chaque `PUT /api/bot/crypto-state` porte sa génération. Le site écrit l'état par une seule requête : un `update` de la ligne `worker.epoch` à cette valeur, puis l'écriture des trois lignes seulement si cet `update` a trouvé la ligne. L'`update` verrouille la ligne : une prise de génération concurrente attend la fin de l'écriture, ou l'écriture attend la prise, relit la génération et n'écrit rien. Le site répond alors `409`, et le worker écrit `bot.superseded`, puis ne lit ni n'écrit plus rien jusqu'au signal d'arrêt. Il ne sort pas seul : l'hébergeur relancerait un processus sorti, qui prendrait une génération et évincerait à son tour le worker qui vient de la prendre.

La prise et l'écriture doivent viser la même base primaire. `DATABASE_READONLY_URL` ne sert qu'à relire l'état au démarrage, après la prise : un réplica en retard y rendrait un instantané plus ancien que la dernière écriture, et les clés reçues entre les deux seraient perdues.

Doli prend sa génération avant de relire l'état : toute écriture de l'ancien worker est soit déjà en base quand il la relit, soit refusée. Les clés d'un lot refusé ne sont pas perdues : leurs messages `to_device` restent sur le serveur tant qu'aucun `/sync` n'a avancé au-delà du jeton gardé, et le nouveau worker repart de ce jeton.

Rejouer une écriture déjà faite réécrit les mêmes valeurs ; un worker relancé après un plantage prend une nouvelle génération. Aucune étape ne demande de nettoyage.

Écarté : un bail à durée (le nouveau worker attend que l'ancien le rende ou qu'il expire). Il évite tout chevauchement, mais dépend d'horloges et d'une durée, et un worker planté bloque son successeur jusqu'à l'expiration. La génération ne demande ni horloge ni durée.

Limites. L'ancien worker traite encore le lot en cours avant d'apprendre qu'il est remplacé : une mention arrivée pendant le chevauchement peut recevoir deux réponses, comme avant. Il peut aussi publier des clés à usage unique que l'instantané du nouveau ignore ; le cas demande que le serveur en manque pendant le chevauchement. Deux conteneurs `worker` lancés ensemble se remplacent l'un l'autre à chaque redémarrage : l'app de l'assistant tourne à un conteneur.

### Mesuré dans un prototype

Avec la version 19.2.0 sous Node 26 (le worker tourne sous Node 22, à revérifier dans la PR 1) :

- `OlmMachine` s'ouvre sur `fake-indexeddb` et demande de publier ses clés ;
- après sérialisation puis restauration dans un nouveau processus, la clé d'identité est la même ;
- l'instantané d'un appareil neuf pèse 22 Ko ;
- le paquet cherche son fichier `.wasm` dans `./pkg/`, à côté du module : `scripts/build-jobs.mjs` le copie dans `dist/jobs/pkg/`, pour que les jobs tournent toujours sans `node_modules`. Le paquet n'a pas de `postinstall`.

## Découpage

Chaque PR laisse Doli en état de marche dans les salons non chiffrés.

1. **Appareil** (faite). Dépendances, instantané et route `/api/bot/crypto-state` (instantané et jeton dans une transaction), ouverture de `OlmMachine` au démarrage. Chaque lot de `/sync` lui passe `to_device`, `device_lists` et les compteurs de clés, puis Doli envoie les requêtes sortantes. Vérification : la session de Doli apparaît dans Tchap avec ses clés publiées, et l'identité survit à un redéploiement.
2. **Lecture** (faite). Les événements `m.room.encrypted` de `/sync`, de `fetchEvent` et de `fetchThread` sont déchiffrés avant `parseSyncResponse`, et un seul worker écrit l'état (génération). Les réponses partent encore en clair. Vérification : une mention dans un salon chiffré produit une ligne `bot_audit`, et un redéploiement écrit `bot.superseded` dans les journaux de l'ancien conteneur.
3. **Écriture.** Dans un salon chiffré, Doli suit ses membres (`/members`), partage la clé de salon avec leurs appareils, puis chiffre messages, modifications et réponses. Les images envoyées sont chiffrées avant l'envoi. Vérification : la réponse s'affiche sans avertissement de déchiffrement dans Tchap.
4. **Fichiers.** Les fichiers chiffrés (AES-CTR, clé JWK, empreinte SHA-256) sont déchiffrés avant d'être déposés dans l'ingestion. Vérification : un dépôt `.zip` défectueux posté dans un salon chiffré reçoit son rapport.
5. **Vérification de l'appareil**, si l'avertissement « session non vérifiée » gêne les modérateurs : signature croisée du compte de Doli, avec une clé de récupération gardée hors du dépôt.

Les fiches `bot-*.md` de `verify-notebooks` changent avec chaque PR qui change un parcours.
