# Phase 10 : mise en service avec Condorcet

[← Vue d'ensemble](overview.md)

## Objectif

Condorcet dépose son premier vrai cahier et le voit publié, avec le déroulé complet de la section 8 du protocole.

## Changements

- Pas de clé S3 pour Condorcet : `POST /api/deliveries/upload-url` lui donne un lien d'envoi signé vers `incoming/` et un lien de lecture de son rapport (section 1 du protocole). Lui transmettre l'adresse du site et le jeton `DELIVERY_NOTIFY_TOKEN`, rien d'autre. La clé `S3_*` de l'app web signe ces liens : en recette et en production, vérifier qu'elle peut écrire dans `incoming/` et lire `reports/`.
- Compléter la section « Transmission » du protocole : délai de traitement, contact.
- Écrire un runbook interne : relancer un dépôt `failed`, lire un rapport, retirer un cahier avec `ingest withdraw`.

## Données

Aucune.

## Vérification

- Exécution : l'essai à un cahier de la section 8 du protocole en recette, puis en production. Chaque point de la liste est coché, avec une preuve rangée dans `verify-notebooks/evidence/`.
