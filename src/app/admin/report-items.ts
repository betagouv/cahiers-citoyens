import type { ReportRow } from "@/lib/admin/dashboard";
import { REPORT_STATUS_LABELS, formatDateTime } from "@/lib/admin/labels";
import { ADMIN_HANDLER } from "@/lib/admin/moderate-report";
import { notebookHref } from "@/lib/notebook-links";
import { notebookPlaceLabel } from "@/lib/notebook-place";
import { REPORT_REASON_LABELS } from "@/lib/page-report/page-report";
import type { ReportItem } from "./_components/reports-panel";

function handlerLabel(handledBy: string): string {
  return handledBy === ADMIN_HANDLER ? "page admin" : handledBy;
}

// « Page masquée par page admin le 09/12/2026 11:00 », ou « À traiter ».
function decision({ status, handledBy, handledAt }: ReportRow): string {
  const label = REPORT_STATUS_LABELS[status];
  if (handledBy === null || handledAt === null) return label;
  return `${label} par ${handlerLabel(handledBy)} le ${formatDateTime(handledAt)}`;
}

export function toReportItem(row: ReportRow): ReportItem {
  const place = notebookPlaceLabel(row) ?? `Cahier ${row.notebookId}`;
  return {
    id: row.id,
    notebookId: row.notebookId,
    place,
    page: row.page,
    pageLabel: `${place}, page ${row.page}`,
    pageHref: notebookHref(row.notebookId, row.page),
    imageHref:
      row.pageState === "gone"
        ? undefined
        : `/admin/pages/${encodeURIComponent(row.notebookId)}/${row.page}`,
    reason: REPORT_REASON_LABELS[row.reason],
    comment: row.comment,
    createdAt: formatDateTime(row.createdAt),
    status: row.status,
    decision: decision(row),
    pageState: row.pageState,
  };
}
