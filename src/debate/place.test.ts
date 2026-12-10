import { describe, expect, it } from "vitest";
import { departmentFromCode, placeFromZipCode } from "./place";

const departments = new Set(["01", "2A", "2B", "25", "75", "974"]);

describe("placeFromZipCode", () => {
  it("garde un code à cinq chiffres et en tire le département", () => {
    expect(placeFromZipCode(" 25300 ", departments)).toEqual({
      postalCode: "25300",
      departmentCode: "25",
    });
    expect(placeFromZipCode("97400", departments)).toEqual({
      postalCode: "97400",
      departmentCode: "974",
    });
  });

  it("sépare la Corse-du-Sud et la Haute-Corse", () => {
    expect(placeFromZipCode("20000", departments).departmentCode).toBe("2A");
    expect(placeFromZipCode("20200", departments).departmentCode).toBe("2B");
  });

  it("rend le zéro perdu d'un code à quatre chiffres", () => {
    expect(placeFromZipCode("1000", departments)).toEqual({
      postalCode: "01000",
      departmentCode: "01",
    });
  });

  it("lit deux chiffres comme un département seul", () => {
    expect(placeFromZipCode("75", departments)).toEqual({
      postalCode: null,
      departmentCode: "75",
    });
    expect(placeFromZipCode("99", departments)).toEqual({
      postalCode: null,
      departmentCode: null,
    });
  });

  it("garde le code postal d'un département inconnu, sans département", () => {
    expect(placeFromZipCode("98000", departments)).toEqual({
      postalCode: "98000",
      departmentCode: null,
    });
  });

  it("laisse vide une saisie inexploitable", () => {
    for (const raw of ["", "abc", "123", "123456"]) {
      expect(placeFromZipCode(raw, departments)).toEqual({
        postalCode: null,
        departmentCode: null,
      });
    }
  });
});

describe("departmentFromCode", () => {
  it("complète un chiffre seul et refuse un code inconnu", () => {
    expect(departmentFromCode("1", departments)).toBe("01");
    expect(departmentFromCode("2A", departments)).toBe("2A");
    expect(departmentFromCode("Non renseigné", departments)).toBeNull();
  });
});
