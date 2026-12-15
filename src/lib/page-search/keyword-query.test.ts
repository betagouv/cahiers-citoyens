import { describe, expect, it } from "vitest";
import {
  highlightedWords,
  isSingleWord,
  parseKeywordQuery,
  replaceWords,
  withoutQuotes,
} from "./keyword-query";

function terms(input: string) {
  return parseKeywordQuery(input).terms;
}

describe("parseKeywordQuery", () => {
  it("fait de chaque mot hors guillemets un terme, mots vides retirés", () => {
    expect(terms("les  personnes âgées")).toEqual([
      { kind: "word", text: "personnes" },
      { kind: "word", text: "âgées" },
    ]);
  });

  it("coupe aux apostrophes et retire la lettre élidée", () => {
    expect(terms("l'école d’AUJOURD qu'il")).toEqual([
      { kind: "word", text: "école" },
      { kind: "word", text: "AUJOURD" },
      { kind: "word", text: "il" },
    ]);
  });

  it("garde un mot à tirets entier et ignore la ponctuation", () => {
    expect(terms("peut-être, retraite !")).toEqual([
      { kind: "word", text: "peut-être" },
      { kind: "word", text: "retraite" },
    ]);
  });

  it("garde les mots vides quand la saisie n'a rien d'autre", () => {
    expect(terms("Les DE la")).toEqual([
      { kind: "word", text: "Les" },
      { kind: "word", text: "DE" },
      { kind: "word", text: "la" },
    ]);
  });

  it("lit les expressions des trois sortes de guillemets, espaces normalisés", () => {
    expect(
      terms('"personnes  âgées" “pouvoir d’achat” « la retraite »'),
    ).toEqual([
      { kind: "phrase", text: "personnes âgées" },
      { kind: "phrase", text: "pouvoir d’achat" },
      { kind: "phrase", text: "la retraite" },
    ]);
  });

  it("place les mots avant les expressions, sans mots vides à côté d'une expression", () => {
    expect(terms('les "personnes âgées" de santé')).toEqual([
      { kind: "word", text: "santé" },
      { kind: "phrase", text: "personnes âgées" },
    ]);
    expect(terms('les "personnes âgées"')).toEqual([
      { kind: "phrase", text: "personnes âgées" },
    ]);
  });

  it("fait du reste de la saisie l'expression d'un guillemet non fermé", () => {
    expect(terms("santé « personnes âgées")).toEqual([
      { kind: "word", text: "santé" },
      { kind: "phrase", text: "personnes âgées" },
    ]);
  });

  it("ignore une expression vide et une saisie vide", () => {
    expect(terms('retraite "" « … »')).toEqual([
      { kind: "word", text: "retraite" },
    ]);
    expect(terms("   ")).toEqual([]);
  });
});

describe("highlightedWords", () => {
  it("donne les mots des termes, expressions comprises, sans mots vides", () => {
    expect(
      highlightedWords(
        parseKeywordQuery('santé "pouvoir d\'achat des ménages"'),
      ),
    ).toEqual(["santé", "pouvoir", "achat", "ménages"]);
  });

  it("garde les mots vides s'il n'y a qu'eux", () => {
    expect(highlightedWords(parseKeywordQuery('"de la"'))).toEqual([
      "de",
      "la",
    ]);
  });
});

describe("replaceWords", () => {
  const replacements = new Map([
    ["educaton", "éducation"],
    ["retrite", "retraite"],
  ]);

  it("remplace les mots à leur place et garde le reste de la saisie", () => {
    expect(replaceWords("l'educaton, la  retrite et l'eau", replacements)).toBe(
      "l'éducation, la  retraite et l'eau",
    );
  });

  it("ne touche ni aux expressions ni aux mots composés", () => {
    for (const keyword of [
      '"educaton"',
      "« educaton populaire »",
      "“educaton",
      "anti-educaton",
    ]) {
      expect(replaceWords(`${keyword}`, replacements)).toBe(keyword);
    }
    expect(replaceWords('educaton "retrite" retrite', replacements)).toBe(
      'éducation "retrite" retraite',
    );
  });
});

describe("withoutQuotes", () => {
  it.each([
    ['"impôts locaux"', "impôts locaux"],
    ["école « personnes âgées »", "école personnes âgées"],
    ["“retraite", "retraite"],
    ["retraite", "retraite"],
  ])("%j devient %j", (input, expected) => {
    expect(withoutQuotes(input)).toBe(expected);
  });
});

describe("isSingleWord", () => {
  it.each([
    ["retr", true],
    ["les retr", true],
    ["impôts locaux", false],
    ['"retr"', false],
  ])("%j : %j", (input, expected) => {
    expect(isSingleWord(parseKeywordQuery(input))).toBe(expected);
  });
});
