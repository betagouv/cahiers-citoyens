"use server";

import { refresh } from "next/cache";
import { getDatabase } from "@/db/client";
import { moderateReport, parseModeration } from "@/lib/admin/moderate-report";
import type { ModerationState } from "@/lib/admin/moderation-message";

export async function moderate(
  _previous: ModerationState,
  formData: FormData,
): Promise<ModerationState> {
  const moderation = parseModeration(formData);
  if (moderation === undefined) return { status: "invalid" };
  try {
    const outcome = await moderateReport(getDatabase(), moderation, new Date());
    refresh();
    return { status: "done", ...outcome };
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin.moderation-failed",
        reportId: moderation.reportId,
        action: moderation.action,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return { status: "failed" };
  }
}
