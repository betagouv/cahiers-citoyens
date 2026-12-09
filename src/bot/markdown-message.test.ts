import { describe, expect, it } from "vitest";
import { formatMarkdown } from "./markdown-message";

function html(markdown: string): string {
  return formatMarkdown(markdown).formatted_body;
}

function body(markdown: string): string {
  return formatMarkdown(markdown).body;
}

const PAGE = "https://cahiers.test/notebooks/CC_00001_1#page-3";

describe("formatMarkdown", () => {
  it("met en page une réponse courte, avec un texte lisible sans HTML", () => {
    const answer = `**2 signalements** à traiter :\n\n- [cahier CC_00001_1, page 3](${PAGE}), *image illisible*, le 9 déc. à 17:33\n- page 7, traitée par @modo:matrix.test.`;

    expect(formatMarkdown(answer)).toEqual({
      body: `2 signalements à traiter :\n\n- cahier CC_00001_1, page 3 (${PAGE}), image illisible, le 9 déc. à 17:33\n- page 7, traitée par @modo:matrix.test.`,
      format: "org.matrix.custom.html",
      formatted_body: `<p><strong>2 signalements</strong> à traiter :</p><ul><li><a href="${PAGE}">cahier CC_00001_1, page 3</a>, <em>image illisible</em>, le 9 déc. à 17:33</li><li>page 7, traitée par <a href="https://matrix.to/#/@modo:matrix.test">@modo:matrix.test</a>.</li></ul>`,
    });
  });

  it("échappe le HTML écrit dans le Markdown, en ligne comme en bloc", () => {
    expect(html("Le commentaire : <script>alert(1)</script>")).toBe(
      "<p>Le commentaire : &lt;script&gt;alert(1)&lt;/script&gt;</p>",
    );
    expect(html('<img src="x" onerror="alert(1)">')).toBe(
      "<p>&lt;img src=&quot;x&quot; onerror=&quot;alert(1)&quot;&gt;</p>",
    );
    expect(html("<div onclick='x'>\nsalut\n</div>")).toBe(
      "<p>&lt;div onclick=&#39;x&#39;&gt;<br>salut<br>&lt;/div&gt;</p>",
    );
    expect(body("a <b>gras</b> & co")).toBe("a <b>gras</b> & co");
  });

  it("ne garde que les liens web", () => {
    expect(html("[clic](javascript:alert(1)) [data](data:text/html,x)")).toBe(
      "<p>clic data</p>",
    );
    expect(
      html('écrire à a@b.fr ou voir https://cahiers.test/?a=1&b="2"'),
    ).toBe(
      '<p>écrire à a@b.fr ou voir <a href="https://cahiers.test/?a=1&amp;b=%222">https://cahiers.test/?a=1&amp;b=&quot;2</a>&quot;</p>',
    );
    expect(body("voir https://cahiers.test/")).toBe(
      "voir https://cahiers.test/",
    );
  });

  it("rend une image par son texte, sans la charger", () => {
    expect(formatMarkdown("![page <3>](https://cahiers.test/p.png)")).toEqual({
      body: "page <3>",
      format: "org.matrix.custom.html",
      formatted_body: "<p>page &lt;3&gt;</p>",
    });
  });

  it("fait des identifiants Matrix des pastilles, hors code, lien et e-mail", () => {
    expect(html("par @jean.dupont-x.fr:agent.test:8448, pas a@b:c")).toBe(
      '<p>par <a href="https://matrix.to/#/@jean.dupont-x.fr:agent.test:8448">@jean.dupont-x.fr:agent.test:8448</a>, pas a@b:c</p>',
    );
    expect(
      html("`@modo:matrix.test` [@modo:matrix.test](https://x.test)"),
    ).toBe(
      '<p><code>@modo:matrix.test</code> <a href="https://x.test/">@modo:matrix.test</a></p>',
    );
  });

  it("garde un lien dans un lien comme texte", () => {
    expect(html("[voir https://a.test](https://b.test)")).toBe(
      '<p><a href="https://b.test/">voir https://a.test</a></p>',
    );
  });

  it("remplace les titres par du gras et rend le reste du Markdown", () => {
    const markdown =
      "# Titre\n\n> cité\n> encore\n\n3. trois\n4. quatre\n   suite\n\n~~barré~~ a\\*b ligne  \nsuivante\n\n---\n\n```sql\nselect 1 < 2\n```\n\n- [ ] tâche";
    expect(formatMarkdown(markdown)).toEqual({
      body: "Titre\n\n> cité\n> encore\n\n3. trois\n4. quatre\n   suite\n\nbarré a*b ligne\nsuivante\n\nselect 1 < 2\n\n- tâche",
      format: "org.matrix.custom.html",
      formatted_body:
        '<p><strong>Titre</strong></p><blockquote><p>cité\nencore</p></blockquote><ol start="3"><li>trois</li><li>quatre\nsuite</li></ol><p><del>barré</del> a*b ligne<br>suivante</p><pre><code>select 1 &lt; 2</code></pre><ul><li>tâche</li></ul>',
    });
  });

  it("numérote une liste à partir de 1 sans attribut start", () => {
    expect(html("1. un\n2. deux")).toBe("<ol><li>un</li><li>deux</li></ol>");
  });

  it("rend un tableau en texte brut", () => {
    expect(formatMarkdown("| a | b |\n|---|---|\n| 1 | 2 |")).toEqual({
      body: "| a | b |\n|---|---|\n| 1 | 2 |",
      format: "org.matrix.custom.html",
      formatted_body: "<p>| a | b |<br>|---|---|<br>| 1 | 2 |</p>",
    });
  });
});
