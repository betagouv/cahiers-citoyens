import { betterAuth } from "better-auth";
import type { DBAdapterInstance } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import {
  authAccounts,
  authRateLimits,
  authSessions,
  authTwoFactors,
  authUsers,
  authVerifications,
} from "@/db/auth-schema";
import { getDatabase } from "@/db/client";
import type { AdminAuthConfig } from "./admin-auth";

export const SESSION_HOURS = 8;
const LOGIN_TRIES = { window: 15 * 60, max: 10 };

// Seuls la connexion, la double authentification et la déconnexion servent :
// les comptes se créent et se réinitialisent par `scripts/admin-account.ts`,
// jamais depuis le site, et la double authentification ne se retire pas.
const DISABLED_PATHS = [
  "/sign-up/email",
  "/update-user",
  "/delete-user",
  "/change-email",
  "/change-password",
  "/set-password",
  "/request-password-reset",
  "/reset-password",
  "/send-verification-email",
  "/verify-email",
  "/two-factor/disable",
  "/two-factor/send-otp",
  "/two-factor/verify-otp",
];

export function createAdminAuth(
  config: AdminAuthConfig,
  database: DBAdapterInstance,
) {
  return betterAuth({
    appName: "Cahiers citoyens",
    baseURL: config.baseUrl,
    secret: config.secret,
    database,
    telemetry: { enabled: false },
    user: { modelName: "authUsers" },
    session: {
      modelName: "authSessions",
      expiresIn: SESSION_HOURS * 3600,
      disableSessionRefresh: true,
    },
    account: { modelName: "authAccounts" },
    verification: { modelName: "authVerifications" },
    emailAndPassword: { enabled: true, disableSignUp: true },
    disabledPaths: DISABLED_PATHS,
    rateLimit: {
      enabled: true,
      storage: "database",
      modelName: "authRateLimits",
      customRules: { "/sign-in/email": LOGIN_TRIES },
    },
    advanced: { cookiePrefix: "cahiers-admin" },
    plugins: [
      twoFactor({
        issuer: "Cahiers citoyens (admin)",
        twoFactorTable: "authTwoFactors",
      }),
      nextCookies(),
    ],
  });
}

export type AdminAuth = ReturnType<typeof createAdminAuth>;

export function databaseAdapter(): DBAdapterInstance {
  return drizzleAdapter(getDatabase(), {
    provider: "pg",
    schema: {
      authUsers,
      authSessions,
      authAccounts,
      authVerifications,
      authTwoFactors,
      authRateLimits,
    },
  });
}

let instance: { secret: string; auth: AdminAuth } | undefined;

// Construite à la première requête, jamais au build : `next build` tourne
// sans base.
export function getAdminAuth(config: AdminAuthConfig): AdminAuth {
  if (instance?.secret !== config.secret) {
    instance = {
      secret: config.secret,
      auth: createAdminAuth(config, databaseAdapter()),
    };
  }
  return instance.auth;
}
