// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { fill, submit } from "./admin-auth-client";

describe("les outils du formulaire", () => {
  it("signalent un champ ou un bouton d'envoi absent", async () => {
    const container = document.createElement("div");

    await expect(fill(container, { code: "123456" })).rejects.toThrow("code");
    await expect(submit(container)).rejects.toThrow("pas d'envoi");
  });
});
