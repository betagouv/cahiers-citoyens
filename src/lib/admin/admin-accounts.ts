import { randomBytes } from "node:crypto";
import type { AdminAuth } from "./auth";

// Les comptes de la page admin, gérés hors du site (`scripts/admin-account.ts`).
// Chaque mot de passe est tiré au hasard et affiché une fois : la personne le
// range dans son gestionnaire de mots de passe, puis active la double
// authentification à sa première connexion.
export type AccountOutcome =
  | { status: "created"; email: string; password: string }
  | { status: "reset"; email: string; password: string }
  | { status: "removed"; email: string }
  | { status: "exists"; email: string }
  | { status: "unknown"; email: string }
  | { status: "invalid-email"; email: string };

export interface AccountSummary {
  email: string;
  name: string;
  twoFactorEnabled: boolean;
}

function normalizeEmail(email: string): string | undefined {
  const value = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : undefined;
}

function newPassword(): string {
  return randomBytes(18).toString("base64url");
}

export async function addAccount(
  auth: AdminAuth,
  email: string,
): Promise<AccountOutcome> {
  const address = normalizeEmail(email);
  if (address === undefined) return { status: "invalid-email", email };
  const context = await auth.$context;
  if (await context.internalAdapter.findUserByEmail(address)) {
    return { status: "exists", email: address };
  }
  const password = newPassword();
  const user = await context.internalAdapter.createUser(
    { email: address, name: address, emailVerified: true },
    { method: "admin" },
  );
  await context.internalAdapter.linkAccount({
    userId: user.id,
    accountId: user.id,
    providerId: "credential",
    password: await context.password.hash(password),
  });
  return { status: "created", email: address, password };
}

async function deleteTwoFactor(
  context: Awaited<AdminAuth["$context"]>,
  userId: string,
): Promise<void> {
  await context.adapter.deleteMany({
    model: "twoFactor",
    where: [{ field: "userId", value: userId }],
  });
}

// Pour un téléphone perdu ou un mot de passe oublié : nouveau mot de passe,
// double authentification à refaire, toutes les sessions fermées.
export async function resetAccount(
  auth: AdminAuth,
  email: string,
): Promise<AccountOutcome> {
  const address = normalizeEmail(email) ?? email;
  const context = await auth.$context;
  const found = await context.internalAdapter.findUserByEmail(address);
  if (!found) return { status: "unknown", email: address };
  const { id } = found.user;
  const password = newPassword();
  await context.internalAdapter.updatePassword(
    id,
    await context.password.hash(password),
  );
  await deleteTwoFactor(context, id);
  await context.internalAdapter.updateUser(id, { twoFactorEnabled: false });
  await context.internalAdapter.deleteUserSessions(id);
  return { status: "reset", email: address, password };
}

export async function removeAccount(
  auth: AdminAuth,
  email: string,
): Promise<AccountOutcome> {
  const address = normalizeEmail(email) ?? email;
  const context = await auth.$context;
  const found = await context.internalAdapter.findUserByEmail(address);
  if (!found) return { status: "unknown", email: address };
  const { id } = found.user;
  await context.internalAdapter.deleteUserSessions(id);
  await context.internalAdapter.deleteAccounts(id);
  await deleteTwoFactor(context, id);
  await context.internalAdapter.deleteUser(id);
  return { status: "removed", email: address };
}

export async function listAccounts(auth: AdminAuth): Promise<AccountSummary[]> {
  const context = await auth.$context;
  const users = await context.internalAdapter.listUsers(undefined, undefined, {
    field: "email",
    direction: "asc",
  });
  return users.map((user) => ({
    email: user.email,
    name: user.name,
    twoFactorEnabled:
      "twoFactorEnabled" in user && user.twoFactorEnabled === true,
  }));
}
