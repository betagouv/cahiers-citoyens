import type { BotDeps } from "./bot-deps";
import { noReportReply, reportReply } from "./delivery-messages";
import type { DeliveryReport } from "./delivery-transfer";
import { type PendingDelivery, postDeliveryReply } from "./handle-delivery";
import { errorMessage } from "./respond";

// Un rapport illisible se relit au passage suivant, jusqu'à la date limite.
async function readReport(
  { reportUrl }: PendingDelivery,
  deps: BotDeps,
): Promise<DeliveryReport | undefined> {
  try {
    return await deps.fetchDeliveryReport(reportUrl);
  } catch (error) {
    deps.log({
      event: "bot.delivery-failed",
      step: "report",
      error: errorMessage(error),
    });
    return undefined;
  }
}

// Vrai quand le dépôt n'est plus à suivre : rapport posté, ou délai dépassé.
async function settle(item: PendingDelivery, deps: BotDeps): Promise<boolean> {
  const report = await readReport(item, deps);
  if (report === undefined && deps.now() < item.deadline) return false;
  const [message, outcome] =
    report === undefined
      ? [noReportReply(item.delivery), "no-report"]
      : [reportReply(item.delivery, report), report.status];
  await postDeliveryReply(
    item,
    { message, txnId: `delivery-report-${item.eventId}`, outcome },
    { delivery: item.delivery },
    deps,
  );
  return true;
}

// Relit une fois le rapport de chaque dépôt en attente, poste le résultat
// dans son fil, et retire de la liste ceux qui sont réglés. Si un appel lève,
// le dépôt reste dans la liste : le même identifiant de transaction évite un
// second message au passage suivant.
export async function checkPendingDeliveries(
  pending: PendingDelivery[],
  deps: BotDeps,
): Promise<void> {
  for (const item of [...pending]) {
    if (await settle(item, deps)) pending.splice(pending.indexOf(item), 1);
  }
}
