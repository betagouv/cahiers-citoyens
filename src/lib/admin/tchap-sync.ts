import {
  conversationReply,
  resultText,
  undoButton,
} from "../page-report/action-reply";
import { reportEdit, statusLine } from "../page-report/report-edit";
import {
  type Fetch,
  PAGE_BUTTONS,
  REPORT_KEY,
  type TchapConfig,
  sendTchapMessage,
} from "../tchap";
import { fetchEvent, reactTo } from "../tchap-account";
import { ADMIN_HANDLER, DECISIONS, type PageResult } from "./moderate-report";

// Nom affiché dans le salon à la place d'un modérateur.
export const ADMIN_DISPLAY_NAME = "la page admin du site";

export interface TchapDecision {
  reportId: string;
  // Le message du signalement dans le salon.
  eventId: string;
  notebookId: string;
  page: number;
  result: PageResult;
  // `page-admin`, ou l'adresse de qui a tranché.
  handledBy: string;
}

function handlerName(handledBy: string): string {
  return handledBy === ADMIN_HANDLER
    ? ADMIN_DISPLAY_NAME
    : `${handledBy} (${ADMIN_DISPLAY_NAME})`;
}

// Les messages du site sont en clair : rien à déchiffrer.
const PLAIN = {
  decryptEvent: (_roomId: string, event: unknown) => Promise.resolve(event),
};

// Reporte dans le salon une décision prise sur la page admin, comme un clic
// sur un bouton de l'assistant : la ligne « ✅ Traité par … » en tête du
// signalement, puis une réponse dans son fil, avec le bouton qui la défait.
// L'assistant retrouve la page sur cette réponse : le bouton marche comme
// les siens.
export async function announceDecision(
  config: TchapConfig,
  decision: TchapDecision,
  now: Date,
  fetch: Fetch,
): Promise<void> {
  const { reportId, eventId, notebookId, page, result, handledBy } = decision;
  const target = { notebookId, page };
  const txnId = crypto.randomUUID();
  const status = DECISIONS[result];
  if (status !== undefined) {
    const original = await fetchEvent(config, config.roomId, eventId, PLAIN, {
      fetch,
    });
    const edit = reportEdit(
      original,
      { eventId, threadRootId: eventId, target, reportId },
      statusLine(status, handlerName(handledBy), now),
    );
    if (edit !== undefined) {
      await sendTchapMessage(config, edit, { fetch, txnId: `${txnId}-edit` });
    }
  }
  const replyId = await sendTchapMessage(
    config,
    {
      ...conversationReply(
        `Depuis la page admin du site${handledBy === ADMIN_HANDLER ? "" : `, par ${handledBy}`} : ${resultText(target, result)}`,
        eventId,
        eventId,
      ),
      [REPORT_KEY]: { notebook_id: notebookId, page, report_id: reportId },
    },
    { fetch, txnId: `${txnId}-reply` },
  );
  const button = undoButton(result);
  if (button !== undefined) {
    await reactTo(config, config.roomId, replyId, PAGE_BUTTONS[button], {
      fetch,
      txnId: `${txnId}-button`,
    });
  }
}
