import { expect, it } from "vitest";
import { moderationMessage } from "./moderation-message";

const target = { notebookId: "CC_A", page: 3, matrixEventId: null };

it.each([
  [{ status: "idle" } as const, undefined],
  [
    { status: "invalid" } as const,
    { severity: "error", text: "Cette action est invalide." },
  ],
  [
    { status: "signed-out" } as const,
    {
      severity: "error",
      text: "Votre session a expiré : rechargez la page pour vous reconnecter.",
    },
  ],
  [
    { status: "failed" } as const,
    {
      severity: "error",
      text: "La page n’a pas pu être modifiée. Réessayez dans un moment.",
    },
  ],
  [
    { status: "done", result: "report-not-found" } as const,
    { severity: "error", text: "Ce signalement n’existe plus." },
  ],
  [
    { status: "done", result: "hidden", ...target } as const,
    { severity: "success", text: "La page 3 du cahier CC_A est masquée." },
  ],
  [
    { status: "done", result: "already-hidden", ...target } as const,
    { severity: "info", text: "La page 3 du cahier CC_A était déjà masquée." },
  ],
  [
    { status: "done", result: "shown", ...target } as const,
    {
      severity: "success",
      text: "La page 3 du cahier CC_A est de nouveau en ligne.",
    },
  ],
  [
    { status: "done", result: "already-visible", ...target } as const,
    { severity: "info", text: "La page 3 du cahier CC_A était déjà en ligne." },
  ],
  [
    { status: "done", result: "kept", ...target } as const,
    {
      severity: "success",
      text: "Signalement traité : la page 3 du cahier CC_A reste en ligne.",
    },
  ],
  [
    { status: "done", result: "not-found", ...target } as const,
    {
      severity: "error",
      text: "La page 3 du cahier CC_A n’est plus en ligne : le signalement reste à traiter.",
    },
  ],
  [
    { status: "done", result: "hidden", ...target, tchap: "failed" } as const,
    {
      severity: "success",
      text: "La page 3 du cahier CC_A est masquée. Le salon Tchap n’a pas pu être prévenu.",
    },
  ],
])("annonce %j", (state, expected) => {
  expect(moderationMessage(state)).toEqual(expected);
});
