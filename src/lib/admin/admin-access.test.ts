import { expect, it } from "vitest";
import { isAdminEnabled } from "./admin-access";

it.each([
  [{ ADMIN_PAGE_ENABLED: "true" }, true],
  [{ ADMIN_PAGE_ENABLED: "1" }, false],
  [{}, false],
])("ouvre la page admin pour %j : %s", (env, expected) => {
  expect(isAdminEnabled(env)).toBe(expected);
});
