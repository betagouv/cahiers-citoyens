import { describe, expect, it } from "vitest";
import { DEBATE_THEMES } from "@/debate/contribution";
import {
  DEBATE_FORMATS,
  debateFilterParams,
  parseDebateFilters,
} from "./debate-filters";

describe("parseDebateFilters", () => {
  it("relit chaque thème et chaque format écrits dans l'URL", () => {
    for (const theme of DEBATE_THEMES) {
      for (const format of DEBATE_FORMATS) {
        const params = debateFilterParams({ theme, format });
        expect(parseDebateFilters(Object.fromEntries(params))).toEqual({
          theme,
          format,
        });
      }
    }
  });

  it("ignore une valeur absente, inconnue ou pas encore proposée", () => {
    expect(parseDebateFilters({})).toEqual({});
    expect(
      parseDebateFilters({ theme: "", format: "questionnaire-rapide" }),
    ).toEqual({});
    expect(
      parseDebateFilters({ theme: "ecological_transition", format: "x" }),
    ).toEqual({});
  });
});

describe("debateFilterParams", () => {
  it("écrit des valeurs lisibles, sans les filtres absents", () => {
    expect(
      debateFilterParams({
        theme: "state_and_public_services",
        format: "local_meeting_report",
      }),
    ).toEqual([
      ["theme", "etat-et-services-publics"],
      ["format", "compte-rendu-de-reunion"],
    ]);
    expect(debateFilterParams({})).toEqual([]);
  });
});
