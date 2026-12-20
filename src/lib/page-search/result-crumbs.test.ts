import { describe, expect, it } from "vitest";
import type { DebateHit } from "@/lib/debate-search/list-contributions";
import type { ListedPage } from "./reader-pages";
import {
  contributionCrumbs,
  debateSourceOf,
  pageCrumbs,
  pageNotebookLabel,
} from "./result-crumbs";

const page: ListedPage = {
  notebookId: "CC_25440_A",
  number: 3,
  width: 1200,
  height: 1700,
  text: "",
  onlineVersion: 1,
  departmentName: "Doubs",
  departmentCode: "25",
  municipalityName: "Palise",
  inseeCode: "25440",
  postalCode: "25870",
  notebookRank: 2,
};

const hit: DebateHit = {
  id: "c1",
  reference: "4-00001",
  formKind: "online_contribution",
  themes: [],
  authorType: null,
  postalCode: "25870",
  departmentCode: "25",
  departmentName: "Doubs",
  createdAt: new Date("2019-02-14T10:00:00Z"),
  meetingDate: null,
  answers: [],
};

describe("pageNotebookLabel", () => {
  it("nomme le cahier par son rang et sa commune", () => {
    expect(pageNotebookLabel(page)).toBe("Cahier 2 de Palise");
    expect(pageNotebookLabel({ ...page, municipalityName: null })).toBe(
      "Cahier 2",
    );
  });
});

describe("pageCrumbs", () => {
  it("passe par le département et la commune jusqu'au cahier", () => {
    expect(pageCrumbs(page, "eau")).toEqual([
      { label: "Doubs (25)", href: "/search?place=25&source=notebooks" },
      { label: "Palise (25870)", href: "/search?place=25440" },
      {
        label: "Cahier citoyen (2)",
        href: "/notebooks/CC_25440_A?q=eau#page-3",
      },
    ]);
  });

  it("se contente de ce que la page sait de son lieu", () => {
    expect(
      pageCrumbs({ ...page, departmentName: null, postalCode: null }, "").map(
        ({ label }) => label,
      ),
    ).toEqual(["Département (25)", "Palise (25)", "Cahier citoyen (2)"]);
    expect(
      pageCrumbs(
        {
          ...page,
          departmentCode: null,
          postalCode: null,
          municipalityName: null,
        },
        "",
      ).map(({ label }) => label),
    ).toEqual(["Cahier citoyen (2)"]);
    expect(
      pageCrumbs({ ...page, departmentCode: null, postalCode: null }, "")[0]
        .label,
    ).toBe("Palise");
  });
});

describe("contributionCrumbs", () => {
  it("passe par le département et le code postal jusqu'à la source", () => {
    expect(
      contributionCrumbs(hit, { place: "25440", keyword: "", exact: false }),
    ).toEqual([
      { label: "Doubs (25)", href: "/search?place=25&source=contributions" },
      { label: "Code postal 25870" },
      {
        label: "Contributions en ligne",
        href: "/search?place=25440&source=contributions",
      },
    ]);
  });

  it("mène un compte rendu sans lieu à sa source", () => {
    const report = {
      ...hit,
      formKind: "local_meeting_report",
      postalCode: null,
      departmentCode: null,
    } as const;

    expect(debateSourceOf(report)).toBe("reports");
    expect(
      contributionCrumbs(report, { place: "25", keyword: "", exact: false }),
    ).toEqual([
      {
        label: "Comptes rendus de réunions locales",
        href: "/search?place=25&source=reports",
      },
    ]);
  });

  it("garde le mot-clé saisi d'une recherche sans lieu", () => {
    expect(
      contributionCrumbs(hit, { place: "", keyword: "educaton", exact: true }),
    ).toEqual([
      { label: "Doubs (25)", href: "/search?place=25&source=contributions" },
      { label: "Code postal 25870" },
      {
        label: "Contributions en ligne",
        href: "/search?place=&q=educaton&exact=1&source=contributions",
      },
    ]);
  });

  it("ne mène nulle part sans lieu ni mot-clé", () => {
    expect(
      contributionCrumbs(hit, { place: "", keyword: "", exact: false }).at(-1),
    ).toEqual({ label: "Contributions en ligne" });
  });
});
