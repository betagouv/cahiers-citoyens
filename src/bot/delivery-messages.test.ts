import { describe, expect, it } from "vitest";
import { failedReply, receivedReply, reportReply } from "./delivery-messages";

const DELIVERY = "delivery-2026-12-10-0931.zip";

describe("receivedReply", () => {
  it("donne le nom d'origine et le nom du dépôt", () => {
    expect(receivedReply("cahiers-novembre.zip", DELIVERY)).toBe(
      "Dépôt reçu : cahiers-novembre.zip est enregistré sous delivery-2026-12-10-0931.zip. Je publie le rapport ici dès qu’il est prêt (quelques minutes).",
    );
  });
});

describe("failedReply", () => {
  it.each([
    ["download", "je n’arrive pas à le télécharger depuis Tchap"],
    ["offer", "le site ne me donne pas de lien d’envoi"],
    ["upload", "l’envoi vers le stockage a échoué"],
  ] as const)("dit pourquoi à l'étape %s", (step, reason) => {
    expect(failedReply(step)).toBe(
      `Je n’ai pas pu déposer ce fichier : ${reason}.`,
    );
  });
});

describe("reportReply", () => {
  it("compte les cahiers d'un dépôt publié", () => {
    expect(
      reportReply(DELIVERY, {
        status: "applied",
        notebooks: { published: 5, replaced: 1, unchanged: 0 },
      }),
    ).toBe(
      "✅ delivery-2026-12-10-0931.zip publié : 5 nouveau(x) cahier(s), 1 remplacé(s), 0 inchangé(s).",
    );
  });

  it("liste les erreurs d'un dépôt refusé, sans les parties absentes", () => {
    expect(
      reportReply(DELIVERY, {
        status: "rejected",
        errors: [
          { notebook: "CC_A", page: 2, message: "Image absente" },
          { notebook: "CC_B", message: "JSON invalide" },
          { page: 4, message: "Page en double" },
          { message: "<b>Archive</b> illisible" },
        ],
      }),
    ).toBe(
      [
        "❌ delivery-2026-12-10-0931.zip refusé, rien n’est publié. 4 erreur(s) :",
        "- CC_A, page 2 : Image absente",
        "- CC_B : JSON invalide",
        "- page 4 : Page en double",
        "- <b>Archive</b> illisible",
      ].join("\n"),
    );
  });

  it("s'arrête à 20 erreurs et compte les autres", () => {
    const errors = Array.from({ length: 23 }, (_, index) => ({
      notebook: `CC_${index + 1}`,
      message: "JSON invalide",
    }));

    const lines = reportReply(DELIVERY, { status: "rejected", errors }).split(
      "\n",
    );

    expect(lines).toHaveLength(22);
    expect(lines[0]).toBe(
      "❌ delivery-2026-12-10-0931.zip refusé, rien n’est publié. 23 erreur(s) :",
    );
    expect(lines[20]).toBe("- CC_20 : JSON invalide");
    expect(lines[21]).toBe("… et 3 autre(s).");
  });

  it("coupe un rapport trop long à 3000 caractères", () => {
    const text = reportReply(DELIVERY, {
      status: "rejected",
      errors: [{ message: "x".repeat(4000) }],
    });

    expect(text).toHaveLength(3000);
    expect(text.endsWith("x…")).toBe(true);
  });

  it("dit qu'un dépôt en échec est de notre côté", () => {
    expect(reportReply(DELIVERY, { status: "failed" })).toBe(
      "⚠️ delivery-2026-12-10-0931.zip n’a pas pu être traité de notre côté. L’équipe est prévenue ; rien à renvoyer.",
    );
  });
});
