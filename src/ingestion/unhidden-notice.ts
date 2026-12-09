import {
  type Fetch,
  PAGE_BUTTONS,
  REPORT_KEY,
  type TchapConfig,
  sendTchapMessage,
} from "../lib/tchap";
import { reactTo } from "../lib/tchap-account";
import type { UnhiddenPage } from "./apply-delivery";
import { errorMessage } from "./error-message";

// Ne lève jamais : un message perdu ne doit pas faire échouer le job. La
// remise en ligne est déjà journalisée par `ingest.page-unhidden`.
export type NotifyUnhidden = (pages: UnhiddenPage[]) => Promise<void>;

export interface UnhiddenNotifierOptions {
  // Salon de modération (`TCHAP_*`). Absent : aucun message.
  tchap: TchapConfig | undefined;
  fetch: Fetch;
  log: (message: string) => void;
}

export function unhiddenText({ notebookId, page }: UnhiddenPage): string {
  return `Cahier ${notebookId}, page ${page} : une nouvelle version au texte modifié est arrivée, la page masquée est de nouveau en ligne. Vérifiez-la, et pour la masquer de nouveau, cliquez sur « ${PAGE_BUTTONS.hide} » sous ce message.`;
}

// Prévient le salon de modération, où la page avait été signalée, qu'une
// page masquée est revenue en ligne avec un nouveau texte. Le message porte
// la page et le bouton « Masquer la page », pour la remasquer d'un clic.
export function createUnhiddenNotifier({
  tchap,
  fetch,
  log,
}: UnhiddenNotifierOptions): NotifyUnhidden {
  return async (pages) => {
    if (tchap === undefined) return;
    for (const page of pages) {
      const txnId = crypto.randomUUID();
      try {
        const eventId = await sendTchapMessage(
          tchap,
          {
            msgtype: "m.text",
            body: unhiddenText(page),
            [REPORT_KEY]: { notebook_id: page.notebookId, page: page.page },
          },
          { fetch, txnId },
        );
        await reactTo(tchap, tchap.roomId, eventId, PAGE_BUTTONS.hide, {
          fetch,
          txnId: `${txnId}-button`,
        });
      } catch (error) {
        log(
          JSON.stringify({
            event: "ingest.notify-failed",
            ...page,
            error: errorMessage(error),
          }),
        );
      }
    }
  };
}
