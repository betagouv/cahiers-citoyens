import { describe, expect, it } from "vitest";
import { csvRows } from "./csv-rows";

async function read(...chunks: string[]): Promise<string[][]> {
  async function* source() {
    yield* chunks;
  }
  const rows: string[][] = [];
  for await (const row of csvRows(source())) rows.push(row);
  return rows;
}

describe("csvRows", () => {
  it("lit les champs cités ou non, sur plusieurs lignes", async () => {
    expect(await read('id,"texte"\r\n1,"un, deux\ntrois"\n2,simple')).toEqual([
      ["id", "texte"],
      ["1", "un, deux\ntrois"],
      ["2", "simple"],
    ]);
  });

  it("garde un guillemet doublé même coupé entre deux morceaux", async () => {
    expect(await read('a,"il dit "', '"oui"""\n')).toEqual([
      ["a", 'il dit "oui"'],
    ]);
  });

  it("ferme un champ cité quand le guillemet finit un morceau", async () => {
    expect(await read('"a"', ",b\n")).toEqual([["a", "b"]]);
  });

  it("ignore les lignes vides et la fin de fichier sans saut de ligne", async () => {
    expect(await read("a\n\n", "b")).toEqual([["a"], ["b"]]);
    expect(await read("")).toEqual([]);
  });
});
