# Protocole de dépôt des cahiers

Format des dépôts que Condorcet transmet à la plateforme. Condorcet produit pour chaque cahier les images des pages, déjà occultées, et leur transcription. La plateforme vérifie le dépôt puis met à jour les cahiers consultables.

Le format des fichiers est celui que Condorcet produit déjà : noms de champs en français, un JSON par cahier, une image par page. La plateforme le convertit à la lecture dans son propre modèle.

## 1. Transmission

Condorcet n'a besoin que de deux choses, transmises par l'équipe de la plateforme : l'adresse du site et un jeton. Aucun accès au stockage S3 : la plateforme fournit pour chaque dépôt un lien d'envoi signé, valable 15 minutes. Un dépôt tient en trois appels (valeurs fictives) :

```bash
SITE=https://cahiers.example.org
TOKEN=jeton-fictif-0123456789

# 1. Demander un lien d'envoi.
curl -s -X POST "$SITE/api/deliveries/upload-url" \
  -H "Authorization: Bearer $TOKEN" > offer.json
DELIVERY=$(jq -r .delivery offer.json)
UPLOAD_URL=$(jq -r .upload_url offer.json)
REPORT_URL=$(jq -r .report_url offer.json)

# 2. Envoyer le ZIP.
curl -sf -T cahiers.zip "$UPLOAD_URL"

# 3. Prévenir la plateforme.
curl -X POST "$SITE/api/deliveries/notify" -H "Authorization: Bearer $TOKEN"
```

L'exemple lit la réponse avec [jq](https://jqlang.org/) ; tout outil qui lit du JSON convient.

**Lien d'envoi.** La réponse de `POST /api/deliveries/upload-url` ressemble à :

```json
{
  "delivery": "delivery-2026-11-24-0930.zip",
  "upload_url": "https://…",
  "report_url": "https://…",
  "expires_at": "2026-11-24T09:45:00.000Z"
}
```

- `delivery` est le nom du dépôt, `delivery-AAAA-MM-JJ-HHMM.zip` en heure UTC (ici le 24 novembre 2026 à 09:30 UTC). La plateforme le tire de l'heure de la demande ; le nom du fichier local n'a pas d'importance.
- `upload_url` reçoit le ZIP par un `PUT` simple, sans en-tête particulier : `curl -T` suffit. Le lien expire à `expires_at`, 15 minutes après la demande ; passé ce délai, en demander un autre.
- `report_url` sert à lire le rapport du dépôt (section 7) pendant 7 jours.

Le corps de la demande est ignoré. Un jeton absent ou faux reçoit `401`.

**Un dépôt par minute.** Deux dépôts ne partagent jamais le même nom. Si un dépôt de la même minute existe déjà, la demande reçoit `409` avec un message et l'en-tête `Retry-After: 60` : attendre une minute, puis redemander un lien.

**Envoi complet.** Un objet S3 n'apparaît qu'une fois son envoi terminé. Tout ZIP reçu est donc complet. Un envoi interrompu se recommence avec le même lien tant qu'il n'a pas expiré.

**Appel de fin.** Une fois l'envoi terminé, `POST /api/deliveries/notify` prévient la plateforme, avec le même jeton. Elle répond `202 {"status":"accepted"}` tout de suite, puis traite le dépôt. Le corps de la requête est ignoré. Appeler deux fois ne pose aucun problème : un second appel dans les 30 s ne lance rien de plus. Un jeton absent ou faux reçoit `401`.

Sans cet appel, ou s'il échoue, le dépôt est quand même traité dans l'heure : la plateforme relève les dépôts reçus toutes les heures.

## 2. Contenu du ZIP

Deux rangements sont admis. La plateforme les distingue d'elle-même : un ZIP dont un nom contient une barre oblique est rangé en dossiers, sinon il est à plat. Les deux donnent le même résultat.

**À plat.** Tous les fichiers sont à la racine du ZIP, sans dossier.

```
delivery-2026-11-24-0930.zip
├── CC_01500_190318_01004_MD_16116.json
├── CC_01500_190318_01004_MD_16116_1.png
├── CC_01500_190318_01004_MD_16116_3.png
├── CC_02100_190211_02999_MD_20001.json
├── CC_02100_190211_02999_MD_20001_1.png
└── …
```

**En dossiers.** Un manifeste à la racine, et un dossier par cahier, nommé d'après son identifiant.

```
delivery-2026-12-03-1000.zip
├── 20261203_EPCC001.json
├── CC_01500_190318_01004_MD_16116/
│   ├── CC_01500_190318_01004_MD_16116.json
│   ├── CC_01500_190318_01004_MD_16116_1.png
│   └── CC_01500_190318_01004_MD_16116_3.png
├── CC_02100_190211_02999_MD_20001/
│   └── …
└── …
```

- Un seul niveau de dossier. Un fichier du dossier `X/` appartient au cahier `X`.
- La racine ne contient que le manifeste, un seul JSON. Mélanger les deux rangements (des cahiers à la racine, d'autres en dossiers) est refusé.

Dans les deux rangements :

- Chaque cahier a un fichier `<id_cahier>.json` et une image par page, nommée `<id_page>.<extension>`, soit `<id_cahier>_<numero_page>.png` : `CC_01500_190318_01004_MD_16116_3.png` est la page 3 de ce cahier.
- L'identifiant du cahier ne change jamais pour un même cahier. Il ne contient que des lettres sans accent, des chiffres, `.`, `_` et `-`.
- Le ZIP ne contient aucun autre fichier. Les noms ne contiennent ni `..` ni barre oblique inverse, et aucun fichier n'est un lien symbolique.
- Les images sont des JPEG ou des PNG. La plateforme reconnaît le type à ses premiers octets, pas à l'extension : un JPEG nommé `.png` est accepté. Les extensions admises sont `.png`, `.jpg` et `.jpeg`.
- Les images sont stockées sans recompression (elles sont déjà compressées). Les JSON sont compressés (Deflate).
- Le ZIP utilise ZIP64 dès qu'il dépasse 4 Go.

### Manifeste

Exemple (données fictives) :

```json
{
  "schema_version": "1.0",
  "hash": "bfb90ea59e57b0da8776f881825641beb87b11c9",
  "delivery_id": "20261203_EPCC001",
  "created_at": "2026-12-03",
  "record_count": 2,
  "index": {
    "CC_01500_190318_01004_MD_16116": "publish",
    "CC_02100_190211_02999_MD_20001": "publish"
  }
}
```

| Champ            | Type   | Signification                                                  |
| ---------------- | ------ | -------------------------------------------------------------- |
| `schema_version` | texte  | Version du format du manifeste                                 |
| `hash`           | texte  | Facultatif. Pas encore vérifié : son calcul reste à documenter |
| `delivery_id`    | texte  | Identifiant du dépôt chez Condorcet                            |
| `created_at`     | texte  | Date de création du dépôt                                      |
| `record_count`   | entier | Nombre de cahiers de l'index, au moins 1                       |
| `index`          | objet  | Action demandée pour chaque cahier, par identifiant de cahier  |

Aucun autre champ n'est admis. La plateforme vérifie que `record_count` vaut le nombre d'entrées de `index`, que `index` nomme exactement les dossiers du ZIP, ni plus ni moins, et que chaque action vaut `publish`. Seule `publish` est prise en charge pour l'instant : les retraits par le manifeste viendront quand leur format sera fixé (section 6).

Un dépôt peut contenir un seul cahier ou plusieurs centaines. Il ne contient que les cahiers nouveaux ou modifiés, mais renvoyer un cahier inchangé ne pose aucun problème.

## 3. JSON d'un cahier

Exemple (données fictives) :

```json
{
  "schema_version": "Campus Condorcet",
  "id_cahier": "CC_01500_190318_01004_MD_16116",
  "metadonnees": {
    "departement": "Ain",
    "numero_departement": "01",
    "commune": "Exempleville",
    "code_insee": "01004",
    "code_postal": "01500",
    "type_transcription_dactylographiee": "automatique",
    "type_transcription_manuscrite": "manuelle"
  },
  "pages": [
    {
      "numero_page": 1,
      "id_page": "CC_01500_190318_01004_MD_16116_1",
      "largeur": 2484,
      "hauteur": 3507,
      "lignes": [
        {
          "id_ligne": "CC_01500_190318_01004_MD_16116_1_1",
          "type_ligne": "dactylographiee",
          "type_zone": "non renseigné",
          "transcription": "Cahier de doléances",
          "polygone": {
            "type": "Polygon",
            "coordinates": [
              [
                [239, 282],
                [904, 282],
                [904, 353],
                [239, 353],
                [239, 282]
              ]
            ]
          }
        }
      ]
    },
    {
      "numero_page": 3,
      "id_page": "CC_01500_190318_01004_MD_16116_3",
      "largeur": 2484,
      "hauteur": 3507,
      "lignes": []
    }
  ]
}
```

| Champ            | Type  | Signification                                                     |
| ---------------- | ----- | ----------------------------------------------------------------- |
| `schema_version` | texte | Version du format chez Condorcet, gardée telle quelle             |
| `id_cahier`      | texte | Identifiant du cahier, identique au nom du fichier JSON           |
| `metadonnees`    | objet | Département, commune et modes de transcription                    |
| `pages`          | liste | Pages du cahier, par numéro croissant, pages sans texte comprises |

`metadonnees` :

| Champ                                | Type  | Signification                                        |
| ------------------------------------ | ----- | ---------------------------------------------------- |
| `departement`                        | texte | Nom du département                                   |
| `numero_departement`                 | texte | Deux chiffres, `2A`, `2B`, ou `97x` outre-mer        |
| `commune`                            | texte | Nom de la commune                                    |
| `code_insee`                         | texte | Code INSEE de la commune, 5 caractères               |
| `code_postal`                        | texte | Code postal, 5 chiffres                              |
| `type_transcription_dactylographiee` | texte | `automatique` ou `manuelle`, pour le texte tapé      |
| `type_transcription_manuscrite`      | texte | `automatique` ou `manuelle`, pour le texte manuscrit |

Chaque élément de `pages` :

| Champ         | Type   | Signification                                                                 |
| ------------- | ------ | ----------------------------------------------------------------------------- |
| `numero_page` | entier | Numéro de la page, à partir de 1                                              |
| `id_page`     | texte  | `<id_cahier>_<numero_page>`, nom de l'image sans extension                    |
| `largeur`     | entier | Largeur de l'image en pixels                                                  |
| `hauteur`     | entier | Hauteur de l'image en pixels                                                  |
| `lignes`      | liste  | Lignes transcrites, dans l'ordre de lecture. Vide si la page n'a pas de texte |

Chaque élément de `lignes` :

| Champ           | Type    | Signification                                                                     |
| --------------- | ------- | --------------------------------------------------------------------------------- |
| `id_ligne`      | texte   | Commence par `<id_page>_`                                                         |
| `type_ligne`    | texte   | `manuscrite` ou `dactylographiee`                                                 |
| `type_zone`     | texte   | Zone de la page, libre (`Corps de la contribution`…). `non renseigné` si inconnue |
| `transcription` | texte   | Texte de la ligne, occulté comme l'image. `null` si la ligne n'est pas transcrite |
| `polygone`      | GeoJSON | Contour de la ligne sur l'image, en pixels depuis le coin haut gauche             |

Tous les champs sont obligatoires, sauf `hash`, et aucun autre n'est admis. Le fichier est en UTF-8.

- `hash`, à la racine du JSON, est facultatif et ignoré : il n'entre ni dans le cahier publié ni dans son empreinte (section 5).
- `transcription` vaut `null` quand la ligne n'est pas transcrite (tampon, passage illisible…). La plateforme la garde comme une ligne vide : son contour reste, sans texte. `null` et `""` donnent la même empreinte.

### Schéma JSON

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "Cahier Condorcet",
  "type": "object",
  "additionalProperties": false,
  "required": ["schema_version", "id_cahier", "metadonnees", "pages"],
  "properties": {
    "schema_version": { "type": "string", "minLength": 1 },
    "hash": { "type": "string" },
    "id_cahier": { "type": "string", "minLength": 1 },
    "metadonnees": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "departement",
        "numero_departement",
        "commune",
        "code_insee",
        "code_postal",
        "type_transcription_dactylographiee",
        "type_transcription_manuscrite"
      ],
      "properties": {
        "departement": { "type": "string", "minLength": 1 },
        "numero_departement": {
          "type": "string",
          "pattern": "^([0-9]{2}|2[AB]|97[0-9])$"
        },
        "commune": { "type": "string", "minLength": 1 },
        "code_insee": {
          "type": "string",
          "pattern": "^([0-9]{2}|2[AB])[0-9]{3}$"
        },
        "code_postal": { "type": "string", "pattern": "^[0-9]{5}$" },
        "type_transcription_dactylographiee": {
          "enum": ["automatique", "manuelle"]
        },
        "type_transcription_manuscrite": { "enum": ["automatique", "manuelle"] }
      }
    },
    "pages": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["numero_page", "id_page", "largeur", "hauteur", "lignes"],
        "properties": {
          "numero_page": { "type": "integer", "minimum": 1 },
          "id_page": { "type": "string", "minLength": 1 },
          "largeur": { "type": "integer", "minimum": 1 },
          "hauteur": { "type": "integer", "minimum": 1 },
          "lignes": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "id_ligne",
                "type_ligne",
                "type_zone",
                "transcription",
                "polygone"
              ],
              "properties": {
                "id_ligne": { "type": "string", "minLength": 1 },
                "type_ligne": { "enum": ["manuscrite", "dactylographiee"] },
                "type_zone": { "type": "string" },
                "transcription": { "type": ["string", "null"] },
                "polygone": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": ["type", "coordinates"],
                  "properties": {
                    "type": { "const": "Polygon" },
                    "coordinates": {
                      "type": "array",
                      "minItems": 1,
                      "items": {
                        "type": "array",
                        "minItems": 4,
                        "items": {
                          "type": "array",
                          "minItems": 2,
                          "maxItems": 2,
                          "items": { "type": "number", "minimum": 0 }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}
```

## 4. Vérifications

La plateforme vérifie, pour chaque cahier :

- le JSON est valide et respecte le schéma ;
- `id_cahier` est le nom du fichier JSON, sans `.json` ;
- les numéros de page croissent strictement : ni doublon, ni retour en arrière. Les trous sont admis (pages 1, 5, 7) ;
- chaque `id_page` vaut `<id_cahier>_<numero_page>`, et chaque `id_ligne` commence par `<id_page>_` ;
- chaque page a son image, et une seule ; c'est un JPEG ou un PNG lisible ;
- chaque image a la largeur et la hauteur annoncées par `largeur` et `hauteur` ;
- chaque polygone tient dans l'image : `0 ≤ x ≤ largeur`, `0 ≤ y ≤ hauteur` ;
- aucun fichier n'est en trop : chaque image appartient à une page annoncée ;
- chaque fichier s'extrait sans erreur (le ZIP contrôle chaque fichier par CRC32) ; un JSON pèse 20 Mo au plus.

Pour le dépôt : le nom suit `delivery-AAAA-MM-JJ-HHMM.zip`, les règles de la section 2 sur les noms (rangement, ni `..`, ni barre oblique inverse, ni lien symbolique, aucun nom en double), et pour un dépôt en dossiers celles du manifeste.

Les fichiers sont rattachés à un cahier par leur nom : `X.json` décrit le cahier `X`, et l'image `X_3.png` est la page 3 du cahier `X`. En dossiers, ce cahier doit aussi être celui du dossier.

**Tout ou rien.** Une seule erreur refuse le dépôt entier. Le rapport liste toutes les erreurs trouvées, pas seulement la première. Condorcet corrige et renvoie : les cahiers inchangés ne sont pas retraités.

## 5. Publication

La plateforme calcule elle-même une empreinte de chaque cahier : SHA-256 des métadonnées, des numéros et dimensions des pages, de chaque image et des lignes (texte, type, zone, polygone), dans l'ordre. `schema_version`, les identifiants de page et de ligne, les noms de fichiers et toute date en sont exclus. Une correction de la commune suffit donc à republier le cahier.

| Cahier dans le ZIP                     | Résultat                     |
| -------------------------------------- | ---------------------------- |
| Inconnu                                | Publié                       |
| Même empreinte que la version en ligne | Rien                         |
| Empreinte différente                   | Remplace la version en ligne |
| Absent du ZIP                          | Rien, il reste en ligne      |

Un ZIP reconstruit avec les mêmes fichiers ne change donc rien, même si ses dates diffèrent.

Une version remplacée n'est plus consultable. La plateforme numérote elle-même les versions successives de chaque cahier et en garde l'historique interne (date, empreinte, `schema_version`).

Les fichiers d'un cahier sont publiés en une seule opération : le site n'affiche jamais un mélange de deux versions.

## 6. Retrait

Le ZIP ne sert pas à retirer un cahier. Sur demande de Condorcet, l'équipe de la plateforme retire le cahier du site, de la recherche et des fichiers servis, avec un motif : `not_publishable`, `sensitive_content`, `source_correction` ou `other`. La plateforme garde une trace interne du retrait.

Un cahier retiré revient en ligne s'il figure de nouveau dans un dépôt.

## 7. Rapport

Après traitement, la plateforme écrit le rapport du dépôt. Condorcet le lit avec le `report_url` reçu à la section 1 :

```bash
curl -s "$REPORT_URL"
```

Tant que le rapport n'est pas écrit, ce lien répond `404`. Un rapport ressemble à :

```json
{
  "schema_version": 1,
  "delivery": "delivery-2026-11-24-0930.zip",
  "received_at": "2026-11-24T09:31:12.000Z",
  "finished_at": "2026-11-24T09:33:40.000Z",
  "status": "applied",
  "notebooks": { "published": 12, "replaced": 3, "unchanged": 85 },
  "errors": []
}
```

- `schema_version` est la version du format du rapport, distincte de celle des cahiers. Elle change si un champ change de sens ou disparaît ; un champ ajouté ne la change pas.
- `status` vaut `applied` (publié), `rejected` (refusé, rien n'est publié) ou `failed` (échec de notre côté, voir plus bas).
- `notebooks` compte les cahiers publiés (nouveaux, ou retirés puis remis en ligne), remplacés et inchangés. Ils valent 0 pour un dépôt refusé. Un dépôt ne retire jamais de cahier (section 6) : il n'y a pas de compteur de retraits.
- En cas de refus, chaque erreur de `errors` indique le cahier (`notebook`), le fichier (`file`), un `code` et un `message`, et si besoin la page : `page` est son numéro, `position` son rang dans la liste `pages` du JSON (une erreur du JSON l'indique, car le numéro peut y être invalide).

Le rapport est écrit par le passage du job qui termine le dépôt : quelques minutes après l'appel de la section 1, ou au passage horaire. Si l'écriture échoue, le passage suivant la refait, avec le même contenu.

**Échec de notre côté.** Si le traitement échoue chez nous (base ou stockage indisponible), la plateforme réessaie aux passages suivants. Après 3 tentatives, elle écrit un rapport `failed` avec l'erreur `processing-failed` et prévient son équipe. Condorcet n'a rien à renvoyer.

**Renvoi d'un nom déjà traité.** Une demande de lien pour une minute déjà prise reçoit `409` (section 1). Si un ZIP portant le nom d'un dépôt déjà publié ou refusé arrive quand même, par exemple renvoyé avec un lien encore valable, il est supprimé sans être lu. Le refus est écrit dans un rapport à part, `reports/delivery-2026-11-24-0930.duplicate.json`, que l'équipe de la plateforme consulte, avec `status: "rejected"` et l'erreur `duplicate-delivery-name` ; le rapport du dépôt d'origine reste intact. Un autre renvoi du même nom remplace ce fichier. Un nouveau dépôt prend un nouvel horodatage.

## 8. Premier échange

Essai avec un seul cahier, puis vérification ensemble :

- dépôt du ZIP et lecture du rapport ;
- affichage de chaque page avec sa transcription ;
- refus d'un dépôt défectueux (image absente, page en double, fichier en trop) ;
- renvoi du même ZIP, puis du même contenu rezippé : aucun changement ;
- remplacement par un contenu modifié ;
- retrait sur demande, puis retour en ligne par un nouveau dépôt.

Points à confirmer avant l'essai :

- les images livrées sont déjà occultées ;
- `id_cahier` est stable et unique pour chaque cahier ;
- les trous de numérotation (pages 1, 5, 7 par exemple) sont-ils normaux ? Pages écartées, ou pages manquantes ?
- nommer les JPEG `.jpg` plutôt que `.png` : la plateforme accepte les deux, mais l'extension ne correspond pas au contenu ;
- signification de `schema_version` (aujourd'hui `Campus Condorcet`) : changera-t-il quand le format évoluera ?
- taille moyenne d'un cahier et rythme prévu des dépôts.
