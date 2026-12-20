import {
  type AccountOutcome,
  addAccount,
  listAccounts,
  removeAccount,
  resetAccount,
} from "./admin-accounts";
import { parseAdminAccess, type AdminAuthConfig } from "./admin-auth";
import { type AdminAuth, createAdminAuth, databaseAdapter } from "./auth";

export const USAGE = `Usage : node dist/jobs/admin-account.mjs <commande>
  ajouter <adresse>        crée un compte et affiche son mot de passe
  reinitialiser <adresse>  nouveau mot de passe, double authentification à refaire
  retirer <adresse>        supprime le compte et ferme ses sessions
  lister                   les comptes et l'état de leur double authentification`;

const COMMANDS = {
  ajouter: addAccount,
  reinitialiser: resetAccount,
  retirer: removeAccount,
};

function describe(outcome: AccountOutcome): string {
  switch (outcome.status) {
    case "created":
    case "reset":
      return [
        `${outcome.status === "created" ? "Compte créé" : "Compte réinitialisé"} : ${outcome.email}`,
        `Mot de passe, affiché une seule fois : ${outcome.password}`,
        "À la première connexion, la page demande d'activer la double authentification.",
      ].join("\n");
    case "removed":
      return `Compte supprimé : ${outcome.email}`;
    case "exists":
      return `Un compte existe déjà pour ${outcome.email} : utilisez « reinitialiser ».`;
    case "unknown":
      return `Aucun compte pour ${outcome.email}.`;
    case "invalid-email":
      return `Adresse invalide : ${outcome.email}`;
  }
}

async function list(auth: AdminAuth): Promise<string> {
  const accounts = await listAccounts(auth);
  if (accounts.length === 0) return "Aucun compte.";
  return accounts
    .map(
      ({ email, twoFactorEnabled }) =>
        `${email}\t${twoFactorEnabled ? "double authentification active" : "double authentification à activer"}`,
    )
    .join("\n");
}

function isCommand(name: string): name is keyof typeof COMMANDS {
  return Object.hasOwn(COMMANDS, name);
}

// Gère les comptes de la page admin depuis un terminal du serveur, avec le
// même environnement que le site. Renvoie le code de sortie.
export async function runAdminAccount(
  args: string[],
  env: Record<string, string | undefined>,
  write: (text: string) => void,
  makeAuth: (config: AdminAuthConfig) => AdminAuth = (config) =>
    createAdminAuth(config, databaseAdapter()),
): Promise<number> {
  const [command = "", email, ...rest] = args;
  const access = parseAdminAccess(env);
  if (access.mode !== "accounts") {
    write(
      "BETTER_AUTH_SECRET et BETTER_AUTH_URL sont obligatoires, comme sur le site.",
    );
    return 1;
  }
  const auth = makeAuth(access.config);
  if (command === "lister" && email === undefined) {
    write(await list(auth));
    return 0;
  }
  if (!isCommand(command) || email === undefined || rest.length > 0) {
    write(USAGE);
    return 2;
  }
  const outcome = await COMMANDS[command](auth, email);
  write(describe(outcome));
  return ["created", "reset", "removed"].includes(outcome.status) ? 0 : 1;
}
