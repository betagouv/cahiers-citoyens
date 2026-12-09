"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert } from "@codegouvfr/react-dsfr/Alert";
import { Button } from "@codegouvfr/react-dsfr/Button";
import { Input } from "@codegouvfr/react-dsfr/Input";
import { RadioButtons } from "@codegouvfr/react-dsfr/RadioButtons";
import { reportPage } from "@/app/report/actions";
import {
  MAX_COMMENT_LENGTH,
  REPORT_REASONS,
  REPORT_REASON_LABELS,
  type ReportTarget,
} from "@/lib/page-report/page-report";
import type { ReportState } from "@/lib/page-report/submit-report";

type Outcome = Exclude<ReportState["status"], "idle">;

const OUTCOMES: Record<
  Outcome,
  { severity: "success" | "error" | "warning"; title: string }
> = {
  sent: {
    severity: "success",
    title: "Merci, votre signalement a été transmis.",
  },
  busy: {
    severity: "warning",
    title: "Trop de signalements en même temps. Réessayez dans un instant.",
  },
  failed: {
    severity: "error",
    title: "Le signalement n’a pas pu être envoyé. Réessayez plus tard.",
  },
  invalid: { severity: "error", title: "Ce signalement est incomplet." },
};

const INITIAL_STATE: ReportState = { status: "idle" };

// Le résultat, annoncé par les lecteurs d'écran et focalisé à son arrivée.
function OutcomeAlert({ status }: { status: ReportState["status"] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (status !== "idle") ref.current?.focus();
  }, [status]);
  return (
    <div ref={ref} role="status" tabIndex={-1} className="fr-mb-4w">
      {status !== "idle" && (
        <Alert
          severity={OUTCOMES[status].severity}
          title={OUTCOMES[status].title}
        />
      )}
    </div>
  );
}

export function ReportForm({ target }: { target: ReportTarget }) {
  const [state, formAction, pending] = useActionState(
    reportPage,
    INITIAL_STATE,
  );
  return (
    <>
      <OutcomeAlert status={state.status} />
      {state.status !== "sent" && (
        <form action={formAction}>
          <input type="hidden" name="notebook" value={target.notebookId} />
          <input type="hidden" name="page" value={target.page} />
          <RadioButtons
            legend="Que voulez-vous signaler ?"
            name="reason"
            options={REPORT_REASONS.map((reason) => ({
              label: REPORT_REASON_LABELS[reason],
              nativeInputProps: { value: reason, required: true },
            }))}
          />
          <Input
            label="Précisez (facultatif)"
            hintText={`${MAX_COMMENT_LENGTH} caractères au plus.`}
            textArea
            nativeTextAreaProps={{
              name: "comment",
              maxLength: MAX_COMMENT_LENGTH,
            }}
          />
          <Button type="submit" disabled={pending}>
            Envoyer le signalement
          </Button>
        </form>
      )}
    </>
  );
}
