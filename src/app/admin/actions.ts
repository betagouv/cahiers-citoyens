"use server";

import { refresh } from "next/cache";
import { getDatabase } from "@/db/client";
import {
  type ModerationOutcome,
  moderateReport,
  parseModeration,
} from "@/lib/admin/moderate-report";
import type { ModerationState } from "@/lib/admin/moderation-message";
import { announceDecision } from "@/lib/admin/tchap-sync";
import { parseTchapConfig } from "@/lib/tchap";
import { currentAdmin } from "./current-admin";

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Le salon n'est prévenu que d'un signalement qu'il a reçu. Sans `TCHAP_*`,
// rien à prévenir. Un échec n'annule pas la décision, déjà en base.
async function tellTchap(
  reportId: string,
  handledBy: string,
  outcome: ModerationOutcome,
  now: Date,
): Promise<"failed" | undefined> {
  const config = parseTchapConfig(process.env);
  if (
    config === undefined ||
    outcome.result === "report-not-found" ||
    outcome.matrixEventId === null
  ) {
    return undefined;
  }
  try {
    await announceDecision(
      config,
      { reportId, handledBy, eventId: outcome.matrixEventId, ...outcome },
      now,
      fetch,
    );
    return undefined;
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin.tchap-failed",
        reportId,
        error: errorText(error),
      }),
    );
    return "failed";
  }
}

export async function moderate(
  _previous: ModerationState,
  formData: FormData,
): Promise<ModerationState> {
  // Une Server Action s'appelle sans passer par la page : elle vérifie
  // elle aussi la session.
  const admin = await currentAdmin();
  if (admin === undefined) return { status: "signed-out" };
  const parsed = parseModeration(formData);
  if (parsed === undefined) return { status: "invalid" };
  const moderation = { ...parsed, handledBy: admin.handler };
  const now = new Date();
  let outcome: ModerationOutcome;
  try {
    outcome = await moderateReport(getDatabase(), moderation, now);
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin.moderation-failed",
        reportId: moderation.reportId,
        action: moderation.action,
        error: errorText(error),
      }),
    );
    return { status: "failed" };
  }
  refresh();
  const tchap = await tellTchap(
    moderation.reportId,
    admin.handler,
    outcome,
    now,
  );
  return { status: "done", ...outcome, ...(tchap && { tchap }) };
}
