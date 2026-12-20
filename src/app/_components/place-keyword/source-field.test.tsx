import { describe, expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { SourceField } from "./source-field";

describe("SourceField", () => {
  it("rend un select natif tant que JavaScript n'a pas pris la main", async () => {
    const html = await renderToHtml(
      <SourceField id="source" initialSource="reports" />,
    );

    expect(html).toMatch(/<select[^>]*id="source"[^>]*name="source"/);
    expect(html).toContain(
      '<option value="reports" selected="">Comptes rendus de réunions locales</option>',
    );
    expect(html).not.toContain('role="combobox"');
  });
});
