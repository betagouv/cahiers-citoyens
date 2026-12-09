#!/bin/sh
# Lance la commande donnée si `DATABASE_URL` est définie, sinon écrit une ligne
# et sort en succès. L'app de l'assistant Tchap, déployée depuis ce dépôt, n'a
# pas `DATABASE_URL` : son `postdeploy` et le cron `ingest` n'y font rien.
if [ -z "$DATABASE_URL" ]; then
  echo "DATABASE_URL absente : « $* » n'est pas lancé." >&2
  exit 0
fi
exec "$@"
