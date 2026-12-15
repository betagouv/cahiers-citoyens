import { expect, it } from "vitest";
import { renderToHtml } from "@/test/render";
import { RemovedFiltersNotice } from "./removed-filters-notice";

it("dit que les sous-filtres ont été retirés, dans une zone annoncée", async () => {
  expect(await renderToHtml(<RemovedFiltersNotice shown />)).toMatch(
    /^<div role="status"><div[^>]*fr-alert--info.*Les filtres thème et format ne s’appliquent qu’au Grand Débat : votre sélection a été retirée\./,
  );
  expect(await renderToHtml(<RemovedFiltersNotice shown={false} />)).toBe(
    '<div role="status"></div>',
  );
});
