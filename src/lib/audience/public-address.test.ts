import { describe, expect, it } from "vitest";
import { publicAddress } from "./public-address";

const SITE = "https://site.example";

function onSite(path: string): string {
  return publicAddress(`${SITE}${path}`, SITE);
}

describe("publicAddress", () => {
  it("garde les codes et les choix fermés d'une recherche", () => {
    expect(
      onSite(
        "/search?place=71106&source=debate&theme=transition-ecologique&format=contribution-libre&exact=1&display=continuous&page=3",
      ),
    ).toBe(
      "https://site.example/search?place=71106&source=debate&theme=transition-ecologique&format=contribution-libre&exact=1&display=continuous&page=3",
    );
    expect(onSite("/search?place=971,972")).toBe(
      "https://site.example/search?place=971%2C972",
    );
  });

  it.each([
    ["/search?place=42&q=Odile+Quesnoy", "/search?place=42"],
    ["/search?q=mon+voisin+Gaston", "/search"],
    ["/search?in=gaston&in=odile&out=quesnoy&page=2", "/search?page=2"],
    ["/search?place=12+rue+des+Lilas&q=eau", "/search"],
    ["/search?place=&source=gaston&theme=odile&format=x", "/search"],
    ["/search?exact=oui&display=odile&page=0612345678", "/search"],
    ["/notebooks/CC_A?q=gaston#page-3", "/notebooks/CC_A"],
    ["/report?notebook=CC_A&page=2", "/report?page=2"],
    ["/faq?mail=odile@exemple.fr", "/faq"],
    ["/search/export?place=42&q=gaston", "/search/export?place=42"],
  ])("retire la saisie de %s", (path, expected) => {
    expect(onSite(path)).toBe(`${SITE}${expected}`);
  });

  it("ne garde que l'origine d'un autre site", () => {
    expect(
      publicAddress("https://moteur.example/search?q=gaston#odile", SITE),
    ).toBe("https://moteur.example/");
  });

  it.each(["", "gaston", "android-app://org.example.app/gaston"])(
    "ignore « %s », qui n'est pas une adresse web",
    (address) => {
      expect(publicAddress(address, SITE)).toBe("");
    },
  );
});
