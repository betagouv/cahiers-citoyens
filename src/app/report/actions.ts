"use server";

import { headers } from "next/headers";
import { createThrottle } from "@/lib/delivery-notify/throttle";
import { notebookExists } from "@/lib/notebooks";
import {
  type ReportState,
  submitReport,
} from "@/lib/page-report/submit-report";
import { parseTchapConfig, sendTchapMessage } from "@/lib/tchap";

// Un signalement au plus toutes les 10 s, pour tout le processus.
const REPORT_INTERVAL_MS = 10_000;

const throttle = createThrottle(REPORT_INTERVAL_MS);

export async function reportPage(
  _previous: ReportState,
  formData: FormData,
): Promise<ReportState> {
  const config = parseTchapConfig(process.env);
  return submitReport(formData, {
    notebookExists,
    throttle,
    now: () => Date.now(),
    origin: (await headers()).get("origin") ?? "",
    send:
      config &&
      ((text) =>
        sendTchapMessage(config, text, {
          fetch,
          txnId: crypto.randomUUID(),
        })),
    log: (line) => console.error(line),
  });
}
