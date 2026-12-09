import type { PageActionKind } from "../lib/tchap";
import type { BotDeps } from "./bot-deps";
import type { BotAction } from "./decide";
import {
  type Preview,
  isExpired,
  parsePreview,
  resultText,
  threadReply,
} from "./page-action";
import { errorMessage, sendReply, showTyping } from "./respond";

type ConfirmAction = Extract<BotAction, { kind: "confirm" }>;

export const EXPIRED_REPLY = "Cette demande a expiré, refaites-la.";

export const ACTION_FAILED_REPLY =
  "La page n’a pas pu être modifiée. Réessayez dans un moment.";

const TOOLS: Record<PageActionKind, string> = {
  hide: "hide_page",
  show: "show_page",
};

interface Answer {
  text: string;
  outcome: string;
}

// Un ✅ sur un autre message qu'un aperçu est courant : il est ignoré sans
// réponse.
async function readPreview(
  { roomId, previewEventId }: ConfirmAction,
  botUserId: string,
  deps: BotDeps,
): Promise<Preview | undefined> {
  try {
    return parsePreview(
      await deps.fetchEvent(roomId, previewEventId),
      botUserId,
    );
  } catch (error) {
    deps.log({ event: "bot.lookup-failed", error: errorMessage(error) });
    return undefined;
  }
}

async function apply(preview: Preview, deps: BotDeps): Promise<Answer> {
  if (isExpired(preview, deps.now())) {
    return { text: EXPIRED_REPLY, outcome: "expired" };
  }
  const { action } = preview;
  try {
    const result =
      action.kind === "hide"
        ? await deps.hidePage(action.notebookId, action.page)
        : await deps.showPage(action.notebookId, action.page);
    return { text: resultText(action, result), outcome: result };
  } catch (error) {
    deps.log({ event: "bot.action-failed", error: errorMessage(error) });
    return { text: ACTION_FAILED_REPLY, outcome: "failed" };
  }
}

// Un modérateur a confirmé un aperçu par ✅ : l'assistant applique l'action
// et en donne le résultat dans le fil. Rejouée, la confirmation ne change
// rien de plus : masquer une page masquée ne fait rien, et la réponse garde
// le même identifiant de transaction.
export async function handleConfirm(
  confirm: ConfirmAction,
  botUserId: string,
  deps: BotDeps,
): Promise<void> {
  const preview = await readPreview(confirm, botUserId, deps);
  if (preview === undefined) return;
  const { roomId } = confirm;
  await showTyping(roomId, botUserId, true, deps);
  const answer = await apply(preview, deps);
  const error = await sendReply(
    roomId,
    threadReply(answer.text, preview.threadRootId, preview.eventId),
    `confirm-${confirm.reactionEventId}`,
    deps,
  );
  await showTyping(roomId, botUserId, false, deps);
  const { action } = preview;
  await deps.recordAudit({
    matrixUser: action.requestedBy,
    room: roomId,
    tool: TOOLS[action.kind],
    params: {
      notebookId: action.notebookId,
      page: String(action.page),
      previewEventId: preview.eventId,
      ...(error === undefined ? {} : { replyError: error }),
    },
    outcome: answer.outcome,
    confirmedBy: confirm.confirmedBy,
  });
}
