"use server";

import { headers } from "next/headers";
import { getDatabase } from "@/db/client";
import { createThrottle } from "@/lib/delivery-notify/throttle";
import { getNotebook, notebookExists } from "@/lib/notebooks";
import { getPageImage } from "@/lib/page-image";
import { loadReportImage } from "@/lib/page-report/report-image";
import { insertReport, setReportEventId } from "@/lib/page-report/report-store";
import {
  type ReportState,
  type ReportTchap,
  submitReport,
} from "@/lib/page-report/submit-report";
import { openObject } from "@/lib/s3-storage";
import {
  PAGE_BUTTONS,
  REPORT_KEY,
  type TchapConfig,
  parseTchapConfig,
  sendTchapMessage,
  uploadTchapMedia,
} from "@/lib/tchap";
import { reactTo } from "@/lib/tchap-account";

// Un signalement au plus toutes les 10 s, pour tout le processus.
const REPORT_INTERVAL_MS = 10_000;

const throttle = createThrottle(REPORT_INTERVAL_MS);

// Un objet par signalement : les boutons reprennent l'identifiant de
// transaction du message qu'ils accompagnent.
function reportTchap(config: TchapConfig): ReportTchap {
  const reportTxnId = crypto.randomUUID();
  return {
    uploadImage: ({ bytes, contentType }, filename) =>
      uploadTchapMedia(config, { bytes, contentType, filename }, { fetch }),
    send: ({ text, html }, { notebookId, page, reportId }, uploaded) => {
      const report = {
        body: text,
        format: "org.matrix.custom.html",
        formatted_body: html,
        [REPORT_KEY]: {
          notebook_id: notebookId,
          page,
          ...(reportId === undefined ? {} : { report_id: reportId }),
        },
      } as const;
      const options = { fetch, txnId: reportTxnId };
      if (uploaded === undefined) {
        return sendTchapMessage(
          config,
          { msgtype: "m.text", ...report },
          options,
        );
      }
      const { image, filename, url } = uploaded;
      return sendTchapMessage(
        config,
        {
          msgtype: "m.image",
          ...report,
          filename,
          url,
          info: {
            mimetype: image.contentType,
            size: image.bytes.byteLength,
            w: image.width,
            h: image.height,
          },
        },
        options,
      );
    },
    async addButtons(eventId) {
      await reactTo(config, config.roomId, eventId, PAGE_BUTTONS.hide, {
        fetch,
        txnId: `${reportTxnId}-button`,
      });
      await reactTo(config, config.roomId, eventId, PAGE_BUTTONS.keep, {
        fetch,
        txnId: `${reportTxnId}-keep`,
      });
    },
  };
}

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
    store: {
      insert: (report) => insertReport(getDatabase(), report),
      setEventId: (reportId, eventId) =>
        setReportEventId(getDatabase(), reportId, eventId),
    },
    tchap: config && reportTchap(config),
    loadImage: (notebookId, page) =>
      loadReportImage(notebookId, page, {
        getNotebook,
        getPageImage,
        openObject,
      }),
    log: (line) => console.error(line),
  });
}
