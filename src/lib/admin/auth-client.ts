import { twoFactorClient } from "better-auth/client/plugins";
import type { FormEvent } from "react";
import { createAuthClient } from "better-auth/react";

// Le navigateur parle à `/api/auth` (`src/app/api/auth/[...all]/route.ts`).
export const authClient = createAuthClient({ plugins: [twoFactorClient()] });

export interface AuthError {
  status: number;
  code?: string | undefined;
}

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Adresse ou mot de passe incorrect.",
  INVALID_PASSWORD: "Mot de passe incorrect.",
  INVALID_CODE:
    "Code incorrect. Vérifiez l’heure du téléphone, puis réessayez.",
  INVALID_BACKUP_CODE: "Code de secours incorrect ou déjà utilisé.",
  ACCOUNT_TEMPORARILY_LOCKED:
    "Trop de codes erronés : le compte est bloqué 15 minutes.",
  INVALID_TWO_FACTOR_COOKIE:
    "La connexion a expiré. Reprenez depuis l’adresse et le mot de passe.",
};

// Le message à montrer pour une erreur renvoyée par Better Auth.
export function authErrorMessage(error: AuthError): string {
  if (error.status === 429) {
    return "Trop de tentatives. Patientez quelques minutes avant de réessayer.";
  }
  return (
    (error.code === undefined ? undefined : MESSAGES[error.code]) ??
    "La connexion n’a pas abouti. Réessayez."
  );
}

// Un champ texte du formulaire, sans les espaces autour.
export function formText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

// Envoie le formulaire sans le vider : un `action` de React 19 remet les
// champs à zéro, et la personne devrait ressaisir son adresse après une
// erreur.
export function submitWith(handler: (form: FormData) => Promise<void>) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handler(new FormData(event.currentTarget));
  };
}
