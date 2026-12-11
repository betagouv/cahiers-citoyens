import { afterEach, describe, expect, it, vi } from "vitest";
import type { AlbertClient } from "../albert";
import { CLASSIFY_PROMPT, classifyRequest } from "./classify";

vi.mock("./albert-config", () => ({ getAlbert: () => undefined }));

function albertReplying(chat: AlbertClient["chat"]): AlbertClient {
  return { embed: vi.fn(), rerank: vi.fn(), chat: vi.fn(chat) };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("classifyRequest", () => {
  it("envoie la consigne et la demande, et lit le thème renvoyé", async () => {
    const albert = albertReplying(() =>
      Promise.resolve(
        '```json\n{"mode": "theme", "include": ["Sécurité", "police"], "exclude": ["gendarmerie"]}\n```',
      ),
    );

    await expect(
      classifyRequest("sécurité mais pas de gendarmerie", albert),
    ).resolves.toEqual({
      kind: "theme",
      theme: { include: ["sécurité", "police"], exclude: ["gendarmerie"] },
    });
    expect(albert.chat).toHaveBeenCalledWith(
      [
        { role: "system", content: CLASSIFY_PROMPT },
        { role: "user", content: "sécurité mais pas de gendarmerie" },
      ],
      { temperature: 0, maxTokens: 1500 },
    );
  });

  it("garde une vraie question", async () => {
    const albert = albertReplying(() =>
      Promise.resolve('{"mode": "question", "include": [], "exclude": []}'),
    );

    await expect(
      classifyRequest(
        "que pensent les habitants des déserts médicaux ?",
        albert,
      ),
    ).resolves.toEqual({ kind: "question" });
  });

  it("se replie sur la question sans Albert", async () => {
    await expect(classifyRequest("montre la santé")).resolves.toEqual({
      kind: "question",
    });
  });

  it("se replie sur la question si Albert échoue, et le note", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const albert = albertReplying(() => Promise.reject(new Error("503")));

    await expect(classifyRequest("montre la santé", albert)).resolves.toEqual({
      kind: "question",
    });
    expect(error).toHaveBeenCalledWith(
      "Recherche : aiguillage en échec",
      new Error("503"),
    );
  });

  it("se replie sur la question pour une réponse sans JSON lisible", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    for (const reply of ["Je ne sais pas.", "} puis {", '{"mode": theme}']) {
      await expect(
        classifyRequest(
          "montre la santé",
          albertReplying(() => Promise.resolve(reply)),
        ),
      ).resolves.toEqual({ kind: "question" });
    }
    expect(error).toHaveBeenCalledTimes(3);
    expect(error).toHaveBeenLastCalledWith(
      "Recherche : aiguillage illisible",
      '{"mode": theme}',
    );
  });
});
