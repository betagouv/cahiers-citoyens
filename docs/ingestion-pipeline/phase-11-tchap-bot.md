# Phase 11 : assistant Tchap (alertes, questions, signalements, retraits)

[← Vue d'ensemble](overview.md)

## Objectif

L'équipe suit la pipeline, interroge le corpus et traite les signalements depuis Tchap, sans ouvrir le tableau de bord ni lire les logs. Elle peut retirer un cahier depuis Tchap, avec la même trace qu'`ingest withdraw`.

Le bot est un agent : une boucle de modèle qui dispose d'outils de lecture et d'outils d'action. Il ne publie rien. La publication reste réservée aux dépôts vérifiés (phases 4 à 7).

## Déjà en place

- **Compte de service.** Un compte Tchap dédié au bot, avec un jeton d'accès sans expiration. Il peut vivre sur un autre serveur Tchap que les salons de l'équipe : les serveurs sont fédérés, mais l'application appelle toujours le serveur du compte (`TCHAP_HOMESERVER_URL`), jamais celui qui apparaît dans l'identifiant d'un salon.
- **Envoi dans un salon.** `src/lib/tchap.ts` poste un message (`m.text` ou `m.image`) et dépose un média par l'API client Matrix, en HTTP simple. Cela suffit dans un salon non chiffré.
- **Signalements.** Le formulaire `/report` poste dans le salon de modération (`TCHAP_ROOM_ID`) le motif, le cahier, la page, son lien, le commentaire, puis l'image de la page. Voir la fiche `report.md` du skill `verify-notebooks`.

## Chiffrement : deux étapes

Les salons de l'équipe peuvent être non chiffrés. Les messages privés de Tchap, eux, le sont toujours.

- **Étape A, sans chiffrement.** Le bot ne répond que dans des salons non chiffrés listés en configuration. Pas de clés à garder : appels HTTP de l'API client Matrix, synchronisation par `/sync` en attente longue.
- **Étape B, chiffrement de bout en bout.** Pour les messages privés et les salons chiffrés : [`@beeper/chat-adapter-matrix`](https://github.com/beeper/chat-adapter-matrix) (MIT, construit sur `matrix-js-sdk`), qui chiffre avec la clé de récupération du compte. Ses clés, son identifiant d'appareil et son état de synchronisation vont en base : le disque d'un conteneur Scalingo est effacé à chaque redémarrage. Prérequis : un PoC qui lit et répond dans un salon chiffré sous Node, puis encore après un redémarrage avec l'état en base. Ce PoC n'a pas encore tourné.

Tout ce qui fait l'agent (outils, confirmation, journal, droits) est commun aux deux étapes. L'étape B ne remplace que la couche de connexion.

## Changements

- **Point d'entrée.** `src/bot/tchap.ts`, compilé par `scripts/build-jobs.mjs` en `dist/jobs/tchap-bot.mjs` comme le job d'ingestion (phase 1), lancé par Node. Nouvelle ligne du `Procfile` : `worker: node dist/jobs/tchap-bot.mjs`.
- **Synchronisation.** Le bot suit `/sync` en continu et garde le jeton `next_batch` en base (`bot_state`) : après un redémarrage, il reprend là où il s'était arrêté sans relire l'historique ni répondre deux fois.
- **Questions (lecture seule).** Sur mention, une boucle d'agent (modèle servi par Albert) dispose de trois outils :
  - `corpus_stats` : cahiers en ligne et retirés, pages, dépôts par statut ;
  - `search_notebooks` : la recherche hybride de `src/lib/search`, avec citations (cahier, page) ;
  - `query_readonly` : une requête SQL `SELECT` sur une connexion dont le rôle Postgres n'a que le droit de lecture, avec un délai maximal et un nombre de lignes plafonné. La connexion s'ouvre directement avec ce rôle : une connexion administrateur suivie de `SET ROLE` laisse une requête reprendre le rôle administrateur.
- **Actions (avec confirmation).** `withdraw_notebook(id, motif)` et `delivery_details(nom du ZIP)`. Un outil d'écriture n'agit jamais directement : le bot poste un aperçu (cahier, motif, conséquences) et attend une réaction ✅ d'un compte autorisé sur cet aperçu. Le retrait appelle la même fonction que la commande `ingest withdraw` de la phase 8. Il supprime les images du stockage : seul un nouveau dépôt les ramène.
- **Signalements.** En réponse à un signalement posté par le formulaire, un modérateur mentionne le bot (« retire-le, contenu sensible ») : le bot lit le message auquel on répond pour connaître le cahier et la page, puis passe par le même aperçu et la même confirmation.
- **Alertes.** Le bot remplace le webhook générique de la phase 9. Il relit `deliveries` à chaque cycle et poste dans le salon de l'équipe chaque transition finale (`applied` avec ses compteurs, `rejected` avec ses erreurs, `failed`) et chaque alerte de la phase 9. Une colonne `notified_at` évite les doublons après un redémarrage.
- **Droits.** Deux listes en variables d'environnement : les salons où le bot répond (`TCHAP_BOT_ROOM_IDS`), les comptes qui peuvent confirmer une action (`TCHAP_MODERATOR_IDS`). Hors de ces listes, le bot ignore le message.
- **Journal.** Chaque demande, confirmation et action est inscrite dans `bot_audit` : compte, salon, outil, paramètres, résultat, date. Le texte des questions n'est pas conservé au-delà de la durée fixée (voir « Décisions ouvertes »).

## Données

- `bot_audit` : `(id, at, matrix_user, room, tool, params jsonb, outcome, confirmed_by)`.
- `bot_state` : clé et valeur. Étape A : le jeton de synchronisation. Étape B : en plus, l'état de l'adaptateur (clés de chiffrement).
- `deliveries.notified_at`.
- Un rôle Postgres en lecture seule, créé par une migration personnalisée, comme `0000_enable-vector.sql`.

## Livraison

Une PR par étape, chacune vérifiée sur un salon Tchap de recette avant la suivante.

1. **Squelette.** Le `worker`, la synchronisation avec reprise, les deux listes de droits, `bot_audit`, et une réponse fixe à une mention. Vérifié en production par un aller-retour dans le salon.
2. **Questions.** Le rôle en lecture seule et les trois outils de lecture, avec la boucle d'agent sur Albert.
3. **Retraits.** `withdraw_notebook` avec aperçu et confirmation ✅, y compris en réponse à un signalement.
4. **Alertes.** `notified_at` et le remplacement du webhook.
5. **Chiffrement (étape B).** Après le PoC.

## Alternatives

| Forme                                                      | Pour                                                             | Contre                                                                         | Choix      |
| ---------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------- |
| Processus `worker` dans ce dépôt                           | Réutilise le schéma, la recherche et le retrait ; un déploiement | Un conteneur payé en permanence                                                | **Retenu** |
| Alertes seules, envoyées par le cron `ingest`              | Pas de conteneur en plus ; possible dans un salon non chiffré    | Pas de questions ni d'actions                                                  | Non        |
| Lien signé dans le message, vers une page de confirmation  | Pas de conteneur en plus                                         | Un lien transféré donne le droit d'agir ; une page d'administration à protéger | Non        |
| Dépôt séparé qui appelle une API de l'application          | Bot réutilisable ailleurs                                        | Une API à écrire, versionner et protéger pour un seul client                   | Non        |
| Connecteur Mattermost ou Matrix d'un outil existant (nao…) | Interface et historique fournis                                  | Pas de Matrix aujourd'hui ; ne connaît ni les dépôts ni les retraits           | Non        |

Le refus d'un `worker` pour l'ingestion (vue d'ensemble) tenait à la latence : un dépôt ne justifie pas un conteneur permanent. Ici, le conteneur sert à tenir la connexion Matrix, que rien d'autre ne fournit.

## Vérification

- Statique : `check`, `lint`, `test`, `build`. Les outils se testent sans Matrix : entrée, appel au domaine, sortie.
- Exécution, sur un salon Tchap de recette :
  - une mention reçoit une réponse, une seule fois, même après un redémarrage du `worker` ;
  - un message d'un salon ou d'un compte hors des listes reste sans effet ;
  - une question sur le corpus reçoit une réponse qui cite cahier et page ;
  - `query_readonly` refuse une écriture au niveau de Postgres, pas seulement dans le code ;
  - un retrait demandé par un compte non autorisé n'aboutit pas ; confirmé par un compte autorisé, le cahier répond 404 et apparaît dans `bot_audit` ;
  - un dépôt défectueux produit une alerte `rejected` avec ses erreurs, une seule fois, même après un redémarrage.

## Décisions ouvertes

- **Chiffrement.** L'étape B est-elle nécessaire, et quand ? Elle dépend du PoC.
- **Modèle.** Albert pour la boucle d'agent : quel modèle sait appeler des outils de façon fiable ?
- **Conservation.** Combien de temps garder les questions et réponses dans `bot_audit` ?
- **Salons.** Un salon d'alertes séparé du salon de signalements et de questions, ou un seul ?
- **Retrait réversible.** Faut-il un état « masqué » qui garde les images, avant de confier le retrait au bot ?

## Consignes d'implémentation

- Dépend des phases 5 (statuts, `deliveries`), 8 (retrait) et 9 (alertes). Les questions sur le corpus peuvent arriver avant, sur le schéma actuel.
- Le skill `architect` sur la forme des outils et du circuit de confirmation, `interrogate` sur les droits et le rôle en lecture seule avant merge.
- Aucun identifiant de salon, de compte ni de serveur dans le code, la doc ou les commits : tout passe par les variables d'environnement.
