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

### Mesuré dans un prototype

Avec la version 19.2.0 sous Node 26 (le worker tourne sous Node 22, à revérifier dans la PR 1) :

- `OlmMachine` s'ouvre sur `fake-indexeddb` et demande de publier ses clés ;
- après sérialisation puis restauration dans un nouveau processus, la clé d'identité est la même ;
- l'instantané d'un appareil neuf pèse 22 Ko ;
- le paquet cherche son fichier `.wasm` dans `./pkg/`, à côté du module : `scripts/build-jobs.mjs` le copie dans `dist/jobs/pkg/`, pour que les jobs tournent toujours sans `node_modules`. Le paquet n'a pas de `postinstall`.

## Découpage

Chaque PR laisse Doli en état de marche dans les salons non chiffrés.

1. **Appareil.** Dépendances, instantané et route `/api/bot/crypto-state` (instantané et jeton dans une transaction), ouverture de `OlmMachine` au démarrage. Chaque lot de `/sync` lui passe `to_device`, `device_lists` et les compteurs de clés, puis Doli envoie les requêtes sortantes. Vérification : la session de Doli apparaît dans Tchap avec ses clés publiées, et l'identité survit à un redéploiement.
2. **Lecture.** Les événements `m.room.encrypted` de `/sync`, de `fetchEvent` et de `fetchThread` sont déchiffrés avant `parseSyncResponse`. Vérification : une mention dans un salon chiffré produit une ligne `bot_audit`.
3. **Écriture.** Dans un salon chiffré, Doli suit ses membres (`/members`), partage la clé de salon avec leurs appareils, puis chiffre messages, modifications et réponses. Les images envoyées sont chiffrées avant l'envoi. Vérification : la réponse s'affiche sans avertissement de déchiffrement dans Tchap.
4. **Fichiers.** Les fichiers chiffrés (AES-CTR, clé JWK, empreinte SHA-256) sont déchiffrés avant d'être déposés dans l'ingestion. Vérification : un dépôt `.zip` défectueux posté dans un salon chiffré reçoit son rapport.
5. **Vérification de l'appareil**, si l'avertissement « session non vérifiée » gêne les modérateurs : signature croisée du compte de Doli, avec une clé de récupération gardée hors du dépôt.

Les fiches `bot-*.md` de `verify-notebooks` changent avec chaque PR qui change un parcours.
