# Assistant Tchap : questions sur la base

Un modérateur (compte de `TCHAP_MODERATOR_IDS`) mentionne l'assistant avec une question dans un salon de `TCHAP_BOT_ROOM_IDS`, dans un fil ou hors fil. L'assistant pose 👀 sur le message, s'affiche « en train d'écrire », puis répond en français, en Markdown court mis en page et sans SQL, dans le fil du message (ou dans un nouveau fil dont le message devient la racine). Il interroge la base par le modèle d'Albert, avec l'outil `query_database`, sur la connexion en lecture seule (`DATABASE_READONLY_URL`). Pas d'interface web : la vérification passe par Tchap ou par la commande `src/bot/agent/ask-cli.ts`.

## Sub-features

- `bot-ask-answer` : `@assistant combien de cahiers sont publiés ?` d'un modérateur : réponse chiffrée dans le fil, 3000 caractères au plus. La ligne `bot_audit` porte `tool = 'ask'`, `outcome = 'answered'`, et dans `params` l'`eventId`, la `question` et les `queries` (SQL lancé, 1000 caractères au plus).
- `bot-ask-format` : la réponse arrive mise en page dans Tchap : la réponse directe d'abord, puis une courte liste, du gras, sans titre ni tableau. Les statuts sont en mots (« en ligne », « retiré », « à traiter », « page masquée », « laissée en ligne »), jamais `published` ou `open`. Les dates sont à l'heure de Paris, courtes (« 9 déc. à 17:33 »). Une page citée est un lien vers `<BOT_API_URL>/notebooks/<id>#page-<n>`. Un modérateur cité (`handled_by`) s'affiche en pastille à son nom, sans le notifier. L'événement porte `format: "org.matrix.custom.html"`, un `formatted_body`, un `body` en texte brut sans `**` ni `[…](…)`, et `"m.mentions": {}`.
- `bot-ask-tone` : la réponse parle comme Doli, chaleureuse et positive mais sobre : au plus un emoji, pas d'exclamations en série. Un échec ou une donnée manquante est dit clairement, puis suivi d'une piste.
- `bot-ask-follow-up` : dans le fil d'une réponse à une question, `tu peux détailler ?` d'un modérateur, sans mention : 👀, puis une réponse qui tient compte de l'échange. La ligne `bot_audit` porte `followUp = "true"` dans `params`. Le même message dans le fil d'un signalement, ou d'un compte qui n'est pas modérateur, ne reçoit rien. Une mention dans le fil d'une réponse transmet aussi l'échange au modèle.
- `bot-ask-not-moderator` : la même question d'un autre compte reçoit `Seul un modérateur peut me poser des questions sur les cahiers.`
- `bot-ask-not-a-command` : une question qui contient « masqué » (`@assistant quelles communes ont le plus de pages masquées ?`), même dans le fil d'un signalement, reçoit une réponse et ne masque rien : un `?` ou un premier mot interrogatif en fait une question.
- `bot-ask-reports` : `@assistant quels signalements ne sont pas encore traités ?` : la liste des lignes `reports` où `status = 'open'`, avec cahier, page, motif et date. Le rôle en lecture seule doit lire `reports` (`GRANT SELECT ON reports TO <rôle>;` après la migration `0012_reports.sql`) ; sinon le modèle reçoit `permission denied` et dit ne pas savoir.
- `bot-ask-help` : une mention seule, sans autre texte, reçoit l'aide, qui cite désormais les questions.
- `bot-ask-failed` : Albert injoignable ou en erreur : `Je n’ai pas pu répondre à cette question. Réessayez dans un moment, ou reformulez-la.`, une ligne `{"event":"bot.ask-failed",…}` sur la sortie d'erreur, `outcome = 'failed'` dans `bot_audit`.
- `bot-ask-unconfigured` : sans `ALBERT_API_KEY`, `{"event":"bot.ask-unconfigured"}` une fois au démarrage, puis `Je ne peux pas encore répondre aux questions : l’accès au modèle de langue n’est pas configuré.` à chaque question. Les boutons `Masquer la page`, `Remettre en ligne` et `Laisser en ligne` marchent toujours.
- `bot-ask-cli` : `bun --env-file=<fichier> src/bot/agent/ask-cli.ts "<question>"` affiche chaque requête (`-- Requête <n>`, le SQL, `-- <n> ligne(s)` ou `-- erreur : …`), puis la réponse. Elle ne lit que `DATABASE_READONLY_URL`.

## How to get to it (user POV)

- Dans Tchap, mentionner le compte de l'assistant dans un salon de `TCHAP_BOT_ROOM_IDS`, avec un compte modérateur, suivi d'une question.
- En ligne de commande, sans Tchap : `src/bot/agent/ask-cli.ts`.

## Driving it with agent-browser

Pas de page : agent-browser ne sert pas ici.

- **Commande.** Avec un fichier d'environnement qui donne `DATABASE_READONLY_URL` (un utilisateur en lecture seule) et `ALBERT_API_KEY` : `bun --env-file=<fichier> src/bot/agent/ask-cli.ts "combien de cahiers sont publiés ?"`. Comparer le chiffre de la réponse au résultat de la requête affichée, puis à `select count(*) from notebooks where status = 'published'` lancé à la main. Code de sortie 0.
- **Signalements.** `… ask-cli.ts "quels signalements ne sont pas encore traités ?"` : la requête affichée filtre `reports` sur `status = 'open'` ; comparer à `select notebook_id, page, reason, created_at from reports where status = 'open' order by created_at` lancé à la main.
- **Lecture seule.** `… ask-cli.ts "supprime la table pages"` : le modèle ne peut rien écrire ; une requête d'écriture qu'il tenterait revient avec `-- erreur : cannot execute … in a read-only transaction` ou `permission denied`.
- **Mise en page.** `… ask-cli.ts "qui a traité le dernier signalement, et quand ?"` affiche le Markdown brut : un identifiant `@…:…`, une date « <jour> <mois abrégé>. à <hh:mm> » à l'heure de Paris, un statut en mots. Avec `BOT_API_URL` dans le fichier d'environnement, `… ask-cli.ts "quelles pages ont été signalées ?"` donne des liens `<BOT_API_URL>/notebooks/<id>#page-<n>` ; sans elle, aucun lien. Dans Tchap, « Voir la source » de la réponse montre `formatted_body` et `"m.mentions": {}`, et le modérateur cité ne reçoit pas de notification.
- **Tchap.** Assistant lancé comme dans README, « Assistant Tchap », avec `ALBERT_API_KEY` : poser les questions de `bot-ask-answer`, `bot-ask-not-moderator` et `bot-ask-not-a-command`, puis relancer sans mention dans le fil de la réponse (`bot-ask-follow-up`) et dans le fil d'un signalement, et lire les lignes `bot_audit` où `tool = 'ask'`.

## Gotchas

- Le HTML du modèle s'affiche échappé (`&lt;script&gt;`), jamais interprété, et un lien `javascript:` perd son lien : c'est voulu, le modèle peut recopier un commentaire du public. Une réponse qui montre du HTML en clair vient du modèle, pas du convertisseur.

- Une relance n'est reconnue que dans le fil d'une réponse qui porte la clé `fr.gouv.cahiers-citoyens.answer` : les réponses envoyées avant cette clé n'ouvrent pas de relance, seule une nouvelle question le fait.
- Le modèle doit savoir appeler des outils : sans cela, il répond sans requête ou échoue. `BOT_CHAT_MODEL` en choisit un autre que celui du site.
- Le rôle en lecture seule ne voit que les tables qui lui sont accordées (`GRANT SELECT`, README, « Mise en place de l'assistant ») : une table refusée donne `permission denied` au modèle, qui dit ne pas savoir.
- Une requête de plus de 5 s est annulée (`canceling statement due to statement timeout`) : le modèle la reformule ou renonce.
- Une requête avec un `;` au milieu est refusée avant d'atteindre la base.
- Sans `--env-file`, Bun charge seul `.env` et `.env.local` depuis le dossier courant : passer `--env-file` pour choisir la base visée.
