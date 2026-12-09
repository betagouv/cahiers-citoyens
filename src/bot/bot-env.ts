// Le worker partage l'environnement du site : au démarrage, l'assistant
// efface tout ce dont il n'a pas besoin (accès en écriture à la base,
// stockage, autres clés), pour qu'aucune partie de son code n'y ait accès.
// Liste blanche : une variable ajoutée plus tard au site reste effacée.
const BOT_VARIABLES = /^(TCHAP_|BOT_|ALBERT_)|^DATABASE_READONLY_URL$/;

// Ce dont Node et le système ont besoin pour tourner.
const SYSTEM_VARIABLES =
  /^(PATH|HOME|PWD|USER|SHELL|LANG|LC_[A-Z]+|TZ|TERM|HOSTNAME|NODE_[A-Z_]+|SSL_CERT_(FILE|DIR))$/;

// Efface de `env` les variables hors liste et renvoie leurs noms.
export function scrubEnv(env: Record<string, string | undefined>): string[] {
  const removed = Object.keys(env).filter(
    (name) => !BOT_VARIABLES.test(name) && !SYSTEM_VARIABLES.test(name),
  );
  for (const name of removed) delete env[name];
  return removed;
}
