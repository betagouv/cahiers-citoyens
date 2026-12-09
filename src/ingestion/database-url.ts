// `name` : la variable lue, pour le message d'erreur. Le message ne reprend
// jamais l'URL, qui porte le mot de passe.
export function parseDatabaseUrl(
  value: string | undefined,
  name = "DATABASE_URL",
): string {
  if (!value) throw new Error(`${name} est obligatoire`);
  if (!URL.canParse(value)) {
    throw new Error(`${name} n'est pas une URL valide`);
  }
  const { protocol } = new URL(value);
  if (protocol !== "postgres:" && protocol !== "postgresql:") {
    throw new Error(`${name} doit être une URL postgres (reçu : ${protocol})`);
  }
  return value;
}
