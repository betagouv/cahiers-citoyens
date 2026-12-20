import { describe, expect, it } from "vitest";
import { parseAdminAccess, safeReturnPath } from "./admin-auth";

const SECRET = "s".repeat(32);

describe("parseAdminAccess", () => {
  it("laisse la page ouverte sans aucune variable", () => {
    expect(parseAdminAccess({})).toEqual({ mode: "open" });
    expect(
      parseAdminAccess({ BETTER_AUTH_SECRET: " ", BETTER_AUTH_URL: "" }),
    ).toEqual({ mode: "open" });
  });

  it("demande un compte quand tout est posé", () => {
    expect(
      parseAdminAccess({
        BETTER_AUTH_SECRET: ` ${SECRET} `,
        BETTER_AUTH_URL: "https://cahiers.test",
      }),
    ).toEqual({
      mode: "accounts",
      config: { secret: SECRET, baseUrl: "https://cahiers.test" },
    });
  });

  it.each([
    [{ BETTER_AUTH_SECRET: SECRET }, ["BETTER_AUTH_URL"]],
    [{ BETTER_AUTH_URL: "https://cahiers.test" }, ["BETTER_AUTH_SECRET"]],
    [
      { BETTER_AUTH_SECRET: "court", BETTER_AUTH_URL: "cahiers.test" },
      ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL"],
    ],
    [
      { BETTER_AUTH_SECRET: SECRET, BETTER_AUTH_URL: "ftp://cahiers.test" },
      ["BETTER_AUTH_URL"],
    ],
  ])("ferme la page sur %j", (env, missing) => {
    expect(parseAdminAccess(env)).toEqual({ mode: "misconfigured", missing });
  });
});

it.each([
  [null, "/admin"],
  [undefined, "/admin"],
  ["/admin", "/admin"],
  ["/admin?vue=handled", "/admin?vue=handled"],
  ["/admin/recherches", "/admin/recherches"],
  ["https://ailleurs.test/admin", "/admin"],
  ["//ailleurs.test", "/admin"],
  ["/administrateur", "/admin"],
])("safeReturnPath(%j) vaut %j", (value, expected) => {
  expect(safeReturnPath(value)).toBe(expected);
});
