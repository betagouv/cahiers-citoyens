import { expect, it } from "vitest";
import { authErrorMessage, formText } from "./auth-client";

it.each([
  [
    { status: 401, code: "INVALID_EMAIL_OR_PASSWORD" },
    "Adresse ou mot de passe incorrect.",
  ],
  [
    { status: 401, code: "INVALID_CODE" },
    "Code incorrect. Vérifiez l’heure du téléphone, puis réessayez.",
  ],
  [
    { status: 429, code: "INVALID_CODE" },
    "Trop de tentatives. Patientez quelques minutes avant de réessayer.",
  ],
  [{ status: 500, code: "INCONNU" }, "La connexion n’a pas abouti. Réessayez."],
  [{ status: 500 }, "La connexion n’a pas abouti. Réessayez."],
])("authErrorMessage(%j)", (error, expected) => {
  expect(authErrorMessage(error)).toBe(expected);
});

it("lit un champ texte, vide quand il manque", () => {
  const form = new FormData();
  form.set("code", " 123456 ");

  expect(formText(form, "code")).toBe("123456");
  expect(formText(form, "email")).toBe("");
});
