import { getTableConfig } from "drizzle-orm/pg-core";
import { expect, it } from "vitest";
import {
  authAccounts,
  authRateLimits,
  authSessions,
  authTwoFactors,
  authUsers,
  authVerifications,
} from "./auth-schema";

const TABLES = [
  authAccounts,
  authRateLimits,
  authSessions,
  authTwoFactors,
  authUsers,
  authVerifications,
];

it("rattache sessions, comptes et secrets à leur utilisateur, supprimés avec lui", () => {
  expect(
    TABLES.flatMap((table) => {
      const config = getTableConfig(table);
      return config.foreignKeys.map((foreignKey) => {
        const reference = foreignKey.reference();
        return [
          config.name,
          reference.columns.map(({ name }) => name).join(),
          getTableConfig(reference.foreignTable).name,
          foreignKey.onDelete,
        ];
      });
    }),
  ).toEqual([
    ["auth_accounts", "user_id", "auth_users", "cascade"],
    ["auth_sessions", "user_id", "auth_users", "cascade"],
    ["auth_two_factors", "user_id", "auth_users", "cascade"],
  ]);
});

it("indexe les recherches de Better Auth", () => {
  expect(
    TABLES.flatMap((table) =>
      getTableConfig(table).indexes.map((index) => index.config.name),
    ),
  ).toEqual([
    "auth_accounts_user_id_idx",
    "auth_sessions_user_id_idx",
    "auth_two_factors_secret_idx",
    "auth_two_factors_user_id_idx",
    "auth_verifications_identifier_idx",
  ]);
});
