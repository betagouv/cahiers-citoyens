import { describe, expect, it } from "vitest";
import {
  MEGOLM,
  parseEncryption,
  parseHistoryVisibility,
  roomStateChanges,
} from "./room-state";

function state(type: string, content: unknown, stateKey: unknown = "") {
  return { type, state_key: stateKey, content };
}

describe("parseEncryption", () => {
  it("lit l'algorithme et les périodes de rotation", () => {
    expect(
      parseEncryption({
        algorithm: MEGOLM,
        rotation_period_ms: 604_800_000,
        rotation_period_msgs: 100,
      }),
    ).toEqual({
      algorithm: MEGOLM,
      rotationPeriodMs: 604_800_000,
      rotationPeriodMessages: 100,
    });
  });

  it("garde un contenu caviardé ou mal formé comme un chiffrement inconnu", () => {
    const unknown = {
      algorithm: undefined,
      rotationPeriodMs: undefined,
      rotationPeriodMessages: undefined,
    };
    expect(parseEncryption({})).toEqual(unknown);
    expect(parseEncryption(null)).toEqual(unknown);
    expect(parseEncryption({ algorithm: 1, rotation_period_ms: "1" })).toEqual(
      unknown,
    );
  });
});

describe("parseHistoryVisibility", () => {
  it("lit une visibilité connue, et rien d'autre", () => {
    expect(parseHistoryVisibility({ history_visibility: "joined" })).toBe(
      "joined",
    );
    expect(
      parseHistoryVisibility({ history_visibility: "autre" }),
    ).toBeUndefined();
    expect(parseHistoryVisibility(undefined)).toBeUndefined();
  });
});

describe("roomStateChanges", () => {
  it("lit l'état puis la chronologie de chaque salon rejoint, le plus récent l'emportant", () => {
    expect(
      roomStateChanges({
        rooms: {
          join: {
            "!a:matrix.test": {
              state: {
                events: [
                  state("m.room.history_visibility", {
                    history_visibility: "shared",
                  }),
                ],
              },
              timeline: {
                events: [
                  state("m.room.history_visibility", {
                    history_visibility: "joined",
                  }),
                  state("m.room.encryption", { algorithm: MEGOLM }),
                  state("m.room.history_visibility", {
                    history_visibility: "inconnue",
                  }),
                  state("m.room.encryption", { algorithm: "x" }, "clé"),
                  { type: "m.room.message", content: {} },
                  "pas un événement",
                ],
              },
            },
            "!b:matrix.test": { timeline: { events: [] } },
            "!c:matrix.test": "pas un salon",
          },
        },
      }),
    ).toEqual({
      "!a:matrix.test": {
        historyVisibility: "joined",
        encryption: {
          algorithm: MEGOLM,
          rotationPeriodMs: undefined,
          rotationPeriodMessages: undefined,
        },
      },
    });
  });

  it("accepte une réponse sans salon", () => {
    expect(roomStateChanges({})).toEqual({});
    expect(roomStateChanges({ rooms: { join: [] } })).toEqual({});
    expect(
      roomStateChanges({
        rooms: { join: { "!a:matrix.test": { state: [] } } },
      }),
    ).toEqual({});
  });
});
