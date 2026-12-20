import { expect, it } from "vitest";
import type { DebateHit } from "@/lib/debate-search/list-contributions";
import type { ListedPage } from "./reader-pages";
import {
  contributionDetailTitle,
  contributionPlace,
  contributionText,
  pageDetailTitle,
  pageListTitle,
} from "./result-titles";

const page: ListedPage = {
  notebookId: "CC_A",
  number: 3,
  width: 1200,
  height: 1700,
  text: "",
  onlineVersion: null,
  departmentName: "Doubs",
  departmentCode: "25",
  municipalityName: "Palise",
  inseeCode: "25440",
  postalCode: "25870",
  notebookRank: 1,
};

const hit: DebateHit = {
  id: "c1",
  reference: "3-2098",
  formKind: "online_contribution",
  themes: [],
  authorType: null,
  postalCode: "25870",
  departmentCode: "25",
  departmentName: "Doubs",
  createdAt: new Date("2019-01-13T10:00:00Z"),
  meetingDate: null,
  answers: [
    { question: "Q1 ?", text: "Plus de retraite.", choices: [] },
    { question: "Q2 ?", text: null, choices: ["Oui"] },
    { question: "Q3 ?", text: "Moins d'impôts.", choices: [] },
  ],
};

const palise = "Palise (25870)";

it("titre une page dans la liste et lue seule", () => {
  expect(pageListTitle(page)).toBe("Page 3 · Palise (25870)");
  expect(pageDetailTitle(page)).toBe(
    "Palise (25870) · Cahier citoyen 1 · Page 3",
  );
  expect(pageListTitle({ ...page, municipalityName: null })).toBe("Page 3");
  expect(pageDetailTitle({ ...page, municipalityName: null })).toBe(
    "Cahier citoyen 1 · Page 3",
  );
});

it("situe une contribution par sa commune, son code postal, ou rien", () => {
  expect(contributionPlace(hit, palise, new Set(["25870"]))).toEqual({
    kind: "shared",
    postalCode: "25870",
  });
  expect(contributionPlace(hit, palise, new Set())).toEqual({
    kind: "named",
    label: "Palise (25870)",
  });
  expect(contributionPlace(hit, undefined, new Set())).toEqual({
    kind: "named",
    label: "Code postal 25870",
  });
  expect(
    contributionPlace({ ...hit, postalCode: null }, palise, new Set()),
  ).toEqual({ kind: "none" });
});

it("titre une contribution et un compte rendu lus seuls", () => {
  expect(
    contributionDetailTitle(hit, { kind: "shared", postalCode: "25870" }),
  ).toBe("Commune non précisée (25870) · Contribution en ligne · n° 3-2098");
  expect(
    contributionDetailTitle(
      {
        ...hit,
        formKind: "local_meeting_report",
        meetingDate: "2019-02-25",
      },
      { kind: "named", label: "Code postal 25870" },
    ),
  ).toBe("Code postal 25870 · Compte rendu · Réunion du 25 février 2019");
  expect(contributionDetailTitle(hit, { kind: "none" })).toBe(
    "Contribution en ligne · n° 3-2098",
  );
});

it("cherche le mot-clé dans les réponses ouvertes d'une contribution", () => {
  expect(contributionText(hit)).toBe("Plus de retraite.\nMoins d'impôts.");
});
