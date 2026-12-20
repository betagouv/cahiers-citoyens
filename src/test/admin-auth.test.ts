import { expect, it } from "vitest";
import { totpCode } from "./admin-auth";

it("calcule le code TOTP de la RFC 6238", () => {
  expect(
    totpCode(
      "otpauth://totp/x?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
      59_000,
    ),
  ).toBe("287082");
});
