# Doli entre dans un salon avec l'accord de l'admin

Note de conception. Doli n'agissait que dans les salons de `TCHAP_BOT_ROOM_IDS` et ignorait toute autre invitation. Ajouter un salon demandait un redéploiement. Désormais, Doli demande à l'admin, en privé, et la liste des salons vit en base.

## Le parcours

1. Quelqu'un invite Doli dans un salon hors liste.
2. Doli écrit à chaque admin, dans une conversation privée chiffrée : qui l'invite, le nom du salon, le nombre de membres, s'il est chiffré. Il pose sous ce message deux réactions, ✅ et ❌, les boutons de la demande.
3. Un admin clique. ✅ : Doli rejoint le salon, l'inscrit en base et le confirme. ❌ : Doli refuse l'invitation et le confirme. Si l'invitation a disparu entre-temps, Doli le dit et ne fait rien.

Exclu, banni ou sorti d'un salon autorisé, Doli le retire de la liste. Pour y revenir, il faut une nouvelle invitation, donc un nouvel accord.

## Qui décide : `TCHAP_ADMIN_IDS`

Les admins sont les comptes Matrix de `TCHAP_ADMIN_IDS`, une variable de l'app du worker, jamais copiée en base ni sur le site : c'est la racine de confiance. Une réaction ✅ ou ❌ ne compte que si son auteur est dans cette liste, quel que soit le salon où elle est posée. Le salon privé ne donne aucun droit.

Sans `TCHAP_ADMIN_IDS`, rien ne change : une invitation hors liste est ignorée, et le worker démarre.

## Les données

**Salon autorisé** (`bot_rooms`) : le salon, l'admin qui l'a accepté (ou `TCHAP_BOT_ROOM_IDS` pour un salon repris de la variable), la date, et un sceau.

**Demande** (`bot_room_requests`) : une par salon, avec qui a invité et son état. Elle passe de `pending` à `accepted`, `refused` ou `expired` (l'invitation avait disparu au moment de la décision). Une contrainte de la table impose qu'une demande tranchée porte l'admin et la date, et qu'une demande en attente n'en porte pas. Une nouvelle invitation remet la demande en attente.

**Décision** : la réaction de l'admin, lue dans `/sync`. `decide` la reconnaît avant le contrôle du salon (`room-decision`), puis le traitement relit le message visé.

## Le sceau

Chaque ligne de `bot_rooms` porte un HMAC-SHA256 du tableau JSON `[libellé, salon, admin, date ISO]`. Sa clé dérive de `BOT_CRYPTO_PASSPHRASE` par HKDF-SHA256, avec le libellé `cahiers-citoyens/bot/allowed-room-seal/v1`, propre à cet usage : elle ne sert à rien d'autre, et rien d'autre n'en dérive. La phrase n'existe que dans l'app du worker : le site enregistre le sceau sans pouvoir en produire un, et une ligne écrite à la main en base n'en a pas de valide.

Au démarrage, Doli relit `bot_rooms` et compare chaque sceau à temps constant. Une ligne au sceau invalide ou absent écrit `bot.room-seal-invalid` avec le salon, une fois par démarrage, puis elle est ignorée.

Changer `BOT_CRYPTO_PASSPHRASE` invalide tous les sceaux, comme l'instantané de l'appareil. Les salons encore listés dans `TCHAP_BOT_ROOM_IDS` sont rescellés au démarrage ; les autres sont à faire accepter de nouveau.

## Pourquoi la décision tient après un redémarrage

L'admin peut cliquer des heures plus tard. Le salon à rejoindre ne se lit pas en base : il est dans le message de Doli (clé `fr.gouv.cahiers-citoyens.room-request`), que Doli relit et déchiffre au clic, comme il relit un signalement au clic d'un bouton de modération. Seul un message de son propre compte compte. Les clés de ce message vivent dans l'instantané de l'appareil, qui survit au redémarrage. Ni la base ni le site ne peuvent donc détourner un ✅ vers un autre salon.

L'état de la demande, lui, vit en base. Il sert à ne pas redemander un salon déjà en attente, et à répondre « déjà acceptée » ou « déjà refusée » à un second clic. Il ne donne aucun droit : une demande absente de la base se décide quand même, puisque l'admin a cliqué sur un message de Doli.

## Le salon privé avec l'admin

Doli le cherche dans la liste `m.direct` de son compte, comme le fait un client Matrix : le dernier salon où l'admin est présent ou invité, et qui est chiffré. À défaut, il en crée un (`is_direct`, preset `trusted_private_chat`, `m.room.encryption` dès la création), invite l'admin et l'inscrit dans `m.direct`. Le serveur garde donc cette liste ; Doli n'en copie rien en base.

## La liste des salons en un seul endroit

`decide` lit un ensemble chargé de `bot_rooms` au démarrage, que le worker met à jour après chaque écriture acceptée par le site. Un salon accepté compte dès le lot suivant, sans redémarrage. Un salon retiré à la main en base compte au redémarrage suivant.

### Reprise de `TCHAP_BOT_ROOM_IDS`

À chaque démarrage, les salons encore listés dans `TCHAP_BOT_ROOM_IDS` et absents de la base, ou au sceau invalide, y entrent, scellés. Un salon déjà inscrit ne change pas : relancer ne réécrit rien. Une fois la reprise vue dans les journaux (`bot.room-allowed` avec `by: "TCHAP_BOT_ROOM_IDS"`), la variable est à supprimer. Elle reste facultative ensuite.

## Un seul worker écrit

Les trois écritures (`PUT` et `DELETE /api/bot/rooms/allowed`, `PUT /api/bot/rooms/requests`) portent la génération du worker, comme l'état de l'appareil. Le site les fait sous la même barrière (`epochFence`, `src/lib/bot-api/epoch-fence.ts`) et répond `409` à une génération dépassée. Le worker ne met alors pas sa mémoire à jour et ne confirme rien : le worker plus récent rejoue le lot et prend la décision. Rejoindre, refuser et inscrire sont idempotents.

## Écarté

- **Une liste en variable d'environnement seulement.** Chaque nouveau salon demandait un redéploiement.
- **La liste en base sans sceau.** Le site, ou un accès en écriture à la base, suffirait à faire entrer Doli dans un salon.
- **L'identifiant de la demande en base, relu au clic.** La base pourrait détourner un ✅ vers un autre salon. Le message de Doli porte le salon, et lui seul compte.
- **Relire `bot_rooms` à chaque lot.** `DATABASE_READONLY_URL` peut viser un réplica en retard : un salon tout juste accepté y manquerait.
- **Le salon privé en base.** `m.direct` est l'endroit où Matrix le range, et la sécurité n'en dépend pas.

## Limites

- Le nombre de membres vient du résumé de salon de Matrix 1.15 (`/_matrix/client/v1/room_summary`). Un serveur qui ne le fournit pas donne « Membres : inconnu ».
- Tchap peut imposer ses propres règles d'accès aux salons privés. La création de la conversation n'a été vérifiée que contre un faux serveur.
- Pendant le chevauchement de deux workers au redémarrage, l'ancien peut envoyer une demande que le nouveau renverra : l'admin la reçoit alors deux fois.
