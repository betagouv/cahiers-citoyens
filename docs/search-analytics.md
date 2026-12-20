# Mesure d'audience des recherches

Le site suit dans Matomo ce que les visiteurs cherchent, ce qui ne donne rien et les filtres utilisés, sans cookie et sans transmettre de texte libre. Le code vit dans `src/lib/audience/` et `src/lib/matomo.ts`. Sans `NEXT_PUBLIC_MATOMO_URL` ni `NEXT_PUBLIC_MATOMO_SITE_ID` au build, rien n'est chargé, calculé ni ajouté aux pages.

## Où lire les chiffres

La page `/admin/recherches` du site lit ces rapports avec l'API Reporting de Matomo (`src/lib/admin/search-analytics.ts`) : visites et recherches par jour, mots-clés les plus cherchés, mots-clés sans résultat, sources, issues et filtres, sur 7, 30 ou 90 jours. Elle demande `MATOMO_TOKEN` sur l'app du site, en plus de `NEXT_PUBLIC_MATOMO_URL` et `NEXT_PUBLIC_MATOMO_SITE_ID`.

## Ce qui part, et quand

| Quand                                                                    | Commande          | Valeurs                                                                                                     |
| ------------------------------------------------------------------------ | ----------------- | ----------------------------------------------------------------------------------------------------------- |
| Une page s'ouvre (arrivée, navigation, retour arrière)                   | `trackPageView`   | adresse, titre et provenance nettoyés                                                                       |
| Une recherche par mot-clé affiche ses résultats                          | `trackSiteSearch` | mot-clé sûr ou `(mot rare ou inconnu)` ; catégorie : la source ; pages et contributions trouvées, 0 compris |
| Une recherche sans mot-clé (lieu seul) affiche ses résultats             | `trackEvent`      | `Recherche` / `Sans mot-clé` / `Avec résultat` ou `Sans résultat`                                           |
| Une question en langage courant a sa réponse, passages ou liste de thème | `trackEvent`      | `Recherche` / `Question` / `Avec résultat` ou `Sans résultat`                                               |
| Le lieu saisi n'est pas reconnu                                          | `trackEvent`      | `Recherche` / `Lieu inconnu` / `Sans résultat`                                                              |
| Une recherche par lieu et mot-clé a des filtres actifs                   | `trackEvent`      | `Filtre de recherche` / le filtre / sa valeur, un événement par filtre                                      |
| Un lien sortant ou un téléchargement est cliqué                          | par matomo.js     | l'origine d'un autre site, ou l'adresse nettoyée d'un fichier du site                                       |

Les filtres, action puis nom :

- `Lieu` : `Commune` ou `Département`. Le code du lieu est dans l'adresse de la page ;
- `Source` : `Cahiers citoyens`, `Contributions en ligne` ou `Comptes rendus de réunions locales` (rien pour `Toutes les sources`). Jusqu'en décembre 2026, `Grand Débat` réunissait les deux dernières, et `Thème` et `Format` filtraient ses contributions ;
- `Expression exacte` : `Oui` quand le mot-clé a un passage entre guillemets ;
- `Correction refusée` : `Oui` avec `exact=1`.

Ces noms sont ceux des rapports : en changer un coupe ses statistiques en deux (`search-report.ts`).

`trackSiteSearch` remplace la page vue, comme le demande la [documentation de Matomo](https://developer.matomo.org/guides/tracking-javascript-guide). Une recherche compte une fois par chargement du site : la pagination, le nombre de résultats par page et le retour arrière donnent des pages vues ordinaires, sans événement. Changer de mot-clé, de lieu ou de source fait une nouvelle recherche. Si les résultats n'arrivent pas (erreur, page quittée avant), la page compte comme une page vue au départ du visiteur.

## Ce qui ne part jamais

- **Le texte d'une question**, les mots d'un thème et un lieu en texte libre.
- **Les paramètres d'adresse hors de la liste** de `public-address.ts` : `place` (codes seulement), `source`, `theme`, `format`, `exact`, `display`, `page`. Tout autre paramètre est retiré, y compris ceux de campagne (`mtm_…`, `utm_…`), et les ancres aussi.
- **Le titre d'une page de recherche** : Matomo reçoit `Recherche par mot-clé`, `Recherche par lieu`, `Recherche par question` ou `Recherche par thème`.
- **L'adresse complète d'un autre site**, en provenance comme en lien sortant : l'origine seule.

`cleanRequest` repasse sur chaque requête juste avant son envoi (`setCustomRequestProcessing`), car matomo.js lit de lui-même l'adresse des liens cliqués. « Exporter » y mettrait le mot-clé.

Le chemin de l'adresse part tel quel : une adresse inventée à la main (`/nimporte-quoi`) apparaît dans les pages vues.

## Quand un mot-clé est sûr

`safeKeyword` décide côté serveur, sur le mot réellement cherché (la correction, si la saisie est corrigée). Il envoie les mots en minuscules, sans les mots vides ni les guillemets, si :

- ils sont 4 au plus ;
- la saisie n'a ni chiffre ni `@` ;
- aucun prénom fréquent dans le corpus n'accompagne un autre mot (`first-names.ts`) : « marie martin » donne l'étiquette ;
- chacun figure, accents confondus, dans au moins 200 pages et contributions de toute la France.

Sinon l'étiquette fixe remplace toute la saisie. Sur un corpus réduit, sans les contributions du Grand Débat, presque tout devient l'étiquette.

Mesure du 15 décembre 2026 sur 577 000 contributions, avec 100 prénoms et 100 noms de famille courants en France et 110 sujets de recherche plausibles. Nombre de mots qui passent :

| Seuil   | Prénoms | Noms de famille | Sujets  |
| ------- | ------- | --------------- | ------- |
| 20      | 65      | 63              | 109     |
| 100     | 36      | 36              | 108     |
| **200** | **15**  | **21**          | **106** |
| 500     | 8       | 12              | 103     |

À 200, « lavoir » et « méthaniseur » sont perdus. La règle des prénoms s'ajoute à ce seuil. **Limite connue :** un prénom ou un nom très courant, seul, passe encore (« martin », « marchand »), comme un nom accompagné d'un mot ordinaire (« maire petit »).

Un mot inconnu du corpus donne toujours l'étiquette : les rapports disent combien de recherches échouent ainsi, pas lesquelles.

## Réglages dans l'administration de Matomo

- **Activer la recherche interne du site** (« Suivi de la recherche interne »). Désactivée, Matomo ignore le mot-clé et range la recherche dans les pages vues.
- Ajouter `q`, `in` et `out` aux paramètres d'URL exclus du site : une seconde barrière, si une page était un jour suivie sans ce code.
- Laisser désactivés les modules qui enregistrent la page ou les formulaires (cartes de chaleur, enregistrements de sessions, analyse de formulaires) : ils liraient la saisie sans passer par `cleanRequest`.
- Garder l'anonymisation des adresses IP.
- Les données reçues avant cette version contiennent des adresses et des titres avec la saisie : les purger ou les anonymiser.
