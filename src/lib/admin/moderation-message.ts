import type { ModerationOutcome } from "./moderate-report";

export type ModerationState =
  | { status: "idle" }
  | { status: "invalid" }
  | { status: "signed-out" }
  | { status: "failed" }
  // `tchap` : le salon n'a pas pu être prévenu de la décision.
  | ({ status: "done"; tchap?: "failed" } & ModerationOutcome);

export interface ModerationMessage {
  severity: "success" | "info" | "error";
  text: string;
}

function outcomeMessage(outcome: ModerationOutcome): ModerationMessage {
  if (outcome.result === "report-not-found") {
    return { severity: "error", text: "Ce signalement n’existe plus." };
  }
  const page = `la page ${outcome.page} du cahier ${outcome.notebookId}`;
  switch (outcome.result) {
    case "hidden":
      return { severity: "success", text: `${capitalize(page)} est masquée.` };
    case "already-hidden":
      return {
        severity: "info",
        text: `${capitalize(page)} était déjà masquée.`,
      };
    case "shown":
      return {
        severity: "success",
        text: `${capitalize(page)} est de nouveau en ligne.`,
      };
    case "already-visible":
      return {
        severity: "info",
        text: `${capitalize(page)} était déjà en ligne.`,
      };
    case "kept":
      return {
        severity: "success",
        text: `Signalement traité : ${page} reste en ligne.`,
      };
    case "not-found":
      return {
        severity: "error",
        text: `${capitalize(page)} n’est plus en ligne : le signalement reste à traiter.`,
      };
  }
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Le résultat d'une action de modération, tel que l'annonce la page.
export function moderationMessage(
  state: ModerationState,
): ModerationMessage | undefined {
  switch (state.status) {
    case "idle":
      return undefined;
    case "invalid":
      return { severity: "error", text: "Cette action est invalide." };
    case "signed-out":
      return {
        severity: "error",
        text: "Votre session a expiré : rechargez la page pour vous reconnecter.",
      };
    case "failed":
      return {
        severity: "error",
        text: "La page n’a pas pu être modifiée. Réessayez dans un moment.",
      };
    case "done": {
      const message = outcomeMessage(state);
      return state.tchap === "failed"
        ? {
            ...message,
            text: `${message.text} Le salon Tchap n’a pas pu être prévenu.`,
          }
        : message;
    }
  }
}
