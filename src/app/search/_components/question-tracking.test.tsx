import { afterEach, expect, it, vi } from "vitest";
import { renderToHtml } from "@/test/render";
import { QuestionTracking } from "./question-tracking";

vi.mock("./track-search", () => ({
  TrackSearch: ({ report }: { report: object }) => JSON.stringify(report),
}));

function configure() {
  vi.stubEnv("NEXT_PUBLIC_MATOMO_URL", "https://stats.example/");
  vi.stubEnv("NEXT_PUBLIC_MATOMO_SITE_ID", "7");
}

afterEach(() => vi.unstubAllEnvs());

it("dit qu'une question a été posée et si elle a trouvé", async () => {
  configure();

  const html = await renderToHtml(
    <QuestionTracking question="que dit gaston ?" hasResults={false} />,
  );

  expect(JSON.parse(html.replaceAll("&quot;", '"'))).toEqual({
    kind: "question",
    key: "que dit gaston ?",
    hasResults: false,
    filters: [],
  });
});

it("n'ajoute rien sans question ou sans Matomo", async () => {
  vi.stubEnv("NEXT_PUBLIC_MATOMO_URL", "");
  await expect(
    renderToHtml(<QuestionTracking question="gaston" hasResults />),
  ).resolves.toBe("");

  configure();
  await expect(
    renderToHtml(<QuestionTracking question="" hasResults />),
  ).resolves.toBe("");
});
