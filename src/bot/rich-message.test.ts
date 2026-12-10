import { describe, expect, it } from "vitest";
import { richMessage } from "./rich-message";

describe("richMessage", () => {
  it("met paragraphes, gras et listes en HTML, et en texte pour les autres clients", () => {
    expect(
      richMessage(["Dépôt ", { strong: "reçu" }, "."], {
        list: [["Nouveaux : ", { strong: "3" }], ["Inchangés : 0"]],
      }),
    ).toEqual({
      body: "Dépôt reçu.\n\n- Nouveaux : 3\n- Inchangés : 0",
      format: "org.matrix.custom.html",
      formatted_body:
        "<p>Dépôt <strong>reçu</strong>.</p><ul><li>Nouveaux : <strong>3</strong></li><li>Inchangés : 0</li></ul>",
    });
  });

  it("n'interprète jamais le texte comme du HTML ou du Markdown", () => {
    expect(
      richMessage(["<b>x</b>*y*.zip"], {
        list: [[{ strong: "<i>a</i> & _b_" }]],
      }),
    ).toEqual({
      body: "<b>x</b>*y*.zip\n\n- <i>a</i> & _b_",
      format: "org.matrix.custom.html",
      formatted_body:
        "<p>&lt;b&gt;x&lt;/b&gt;*y*.zip</p><ul><li><strong>&lt;i&gt;a&lt;/i&gt; &amp; _b_</strong></li></ul>",
    });
  });
});
