import { describe, expect, it } from "vitest";
import {
  DELIVERY_TAKEN_REPLY,
  failedReply,
  noReportReply,
  receivedReply,
  reportReply,
} from "./delivery-messages";

const DELIVERY = "delivery-2026-12-10-0931.zip";

describe("receivedReply", () => {
  it("remercie par le prénom et donne le nom d'origine et celui du dépôt", () => {
    expect(receivedReply("cahiers-novembre.zip", DELIVERY, "Camille")).toEqual({
      body: "Merci Camille, dépôt bien reçu.\n\n- Fichier : cahiers-novembre.zip\n- Enregistré sous : delivery-2026-12-10-0931.zip\n\nJe publie le rapport ici dès qu’il est prêt, d’ici quelques minutes.",
      format: "org.matrix.custom.html",
      formatted_body:
        "<p>Merci Camille, dépôt bien reçu.</p><ul><li>Fichier : cahiers-novembre.zip</li><li>Enregistré sous : <strong>delivery-2026-12-10-0931.zip</strong></li></ul><p>Je publie le rapport ici dès qu’il est prêt, d’ici quelques minutes.</p>",
    });
  });

  it("remercie sans prénom quand il est inconnu", () => {
    expect(
      receivedReply("cahiers-novembre.zip", DELIVERY, undefined).body,
    ).toMatch(/^Merci, dépôt bien reçu\.\n/);
  });

  it("affiche le nom du fichier tel quel, sans HTML ni Markdown", () => {
    const reply = receivedReply("<b>x</b>*y*.zip", DELIVERY, undefined);

    expect(reply.body).toContain("- Fichier : <b>x</b>*y*.zip\n");
    expect(reply.formatted_body).toContain(
      "<li>Fichier : &lt;b&gt;x&lt;/b&gt;*y*.zip</li>",
    );
    expect(reply.formatted_body).not.toContain("<b>");
  });

  it("coupe un nom de fichier trop long", () => {
    const reply = receivedReply(`${"a".repeat(300)}.zip`, DELIVERY, undefined);

    expect(reply.body).toContain(`- Fichier : ${"a".repeat(199)}…\n`);
  });
});

describe("failedReply", () => {
  it.each([
    ["download", "Je n’arrive pas à le télécharger depuis Tchap."],
    ["offer", "Le site ne me donne pas de lien d’envoi."],
    ["upload", "L’envoi vers le stockage a échoué."],
  ] as const)("dit pourquoi à l'étape %s", (step, reason) => {
    expect(failedReply(step)).toEqual({
      body: `Je n’ai pas pu déposer ce fichier.\n\n${reason}`,
      format: "org.matrix.custom.html",
      formatted_body: `<p>Je n’ai pas pu déposer ce fichier.</p><p>${reason}</p>`,
    });
  });
});

describe("DELIVERY_TAKEN_REPLY", () => {
  it("demande de renvoyer le fichier dans une minute", () => {
    expect(DELIVERY_TAKEN_REPLY.body).toBe(
      "Un dépôt vient déjà d’être reçu cette minute.\n\nRenvoyez le fichier dans une minute.",
    );
  });
});

describe("noReportReply", () => {
  it("dit que l'équipe est prévenue", () => {
    expect(noReportReply(DELIVERY)).toEqual({
      body: "Toujours pas de rapport pour delivery-2026-12-10-0931.zip après 75 min.\n\nL’équipe est prévenue par les alertes de l’ingestion.",
      format: "org.matrix.custom.html",
      formatted_body:
        "<p>Toujours pas de rapport pour <strong>delivery-2026-12-10-0931.zip</strong> après 75 min.</p><p>L’équipe est prévenue par les alertes de l’ingestion.</p>",
    });
  });
});

describe("reportReply", () => {
  it("compte les cahiers d'un dépôt publié, en liste", () => {
    expect(
      reportReply(DELIVERY, {
        status: "applied",
        notebooks: { published: 5, replaced: 1, unchanged: 0 },
      }),
    ).toEqual({
      body: "✅ delivery-2026-12-10-0931.zip est publié. Cahiers :\n\n- Nouveaux : 5\n- Remplacés : 1\n- Inchangés : 0",
      format: "org.matrix.custom.html",
      formatted_body:
        "<p>✅ <strong>delivery-2026-12-10-0931.zip</strong> est publié. Cahiers :</p><ul><li>Nouveaux : <strong>5</strong></li><li>Remplacés : <strong>1</strong></li><li>Inchangés : <strong>0</strong></li></ul>",
    });
  });

  it("liste les erreurs d'un dépôt refusé, sans les parties absentes ni HTML", () => {
    const reply = reportReply(DELIVERY, {
      status: "rejected",
      errors: [
        { notebook: "CC_A", page: 2, message: "Image absente" },
        { notebook: "CC_B", message: "JSON invalide" },
        { page: 4, message: "Page en double" },
        { message: "<b>Archive</b> *illisible*" },
      ],
    });

    expect(reply.body).toBe(
      [
        "❌ delivery-2026-12-10-0931.zip est refusé, rien n’est publié.",
        "",
        "4 erreur(s) :",
        "",
        "- CC_A, page 2 : Image absente",
        "- CC_B : JSON invalide",
        "- page 4 : Page en double",
        "- <b>Archive</b> *illisible*",
      ].join("\n"),
    );
    expect(reply.formatted_body).toBe(
      "<p>❌ <strong>delivery-2026-12-10-0931.zip</strong> est refusé, rien n’est publié.</p><p>4 erreur(s) :</p><ul><li>CC_A, page 2 : Image absente</li><li>CC_B : JSON invalide</li><li>page 4 : Page en double</li><li>&lt;b&gt;Archive&lt;/b&gt; *illisible*</li></ul>",
    );
  });

  it("s'arrête à 20 erreurs et compte les autres", () => {
    const errors = Array.from({ length: 23 }, (_, index) => ({
      notebook: `CC_${index + 1}`,
      message: "JSON invalide",
    }));

    const lines = reportReply(DELIVERY, {
      status: "rejected",
      errors,
    }).body.split("\n");

    expect(lines).toHaveLength(26);
    expect(lines[2]).toBe("23 erreur(s) :");
    expect(lines[23]).toBe("- CC_20 : JSON invalide");
    expect(lines[25]).toBe("… et 3 autre(s).");
  });

  it("coupe chaque erreur à 150 caractères", () => {
    const { body } = reportReply(DELIVERY, {
      status: "rejected",
      errors: [{ notebook: "CC_A", message: "x".repeat(4000) }],
    });

    expect(body.endsWith(`- CC_A : ${"x".repeat(142)}…`)).toBe(true);
  });

  it("dit qu'un dépôt en échec est de notre côté", () => {
    expect(reportReply(DELIVERY, { status: "failed" }).body).toBe(
      "⚠️ delivery-2026-12-10-0931.zip n’a pas pu être traité de notre côté.\n\nL’équipe est prévenue, vous n’avez rien à renvoyer.",
    );
  });
});
