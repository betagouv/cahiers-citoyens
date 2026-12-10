import { describe, expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { SourceField } from "./source-field";

describe("SourceField", () => {
  it("rend un select natif tant que JavaScript n'a pas pris la main", async () => {
    const html = await renderToHtml(
      <SourceField id="source" initialSource="debate" />,
    );

    expect(html).toMatch(/<select[^>]*id="source"[^>]*name="source"/);
    expect(html).toContain(
      '<option value="debate" selected="">Grand Débat</option>',
    );
    expect(html).not.toContain('role="combobox"');
  });
});
