"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert } from "@codegouvfr/react-dsfr/Alert";
import { Button } from "@codegouvfr/react-dsfr/Button";
import { Table } from "@codegouvfr/react-dsfr/Table";
import { moderate } from "@/app/admin/actions";
import type { PageState } from "@/lib/admin/dashboard";
import type { ModerationAction } from "@/lib/admin/moderate-report";
import {
  type ModerationState,
  moderationMessage,
} from "@/lib/admin/moderation-message";
import type { ReportStatus } from "@/lib/page-report/page-report";

// Un signalement prêt à afficher : les libellés et les dates sont formatés
// côté serveur.
export interface ReportItem {
  id: string;
  page: number;
  pageLabel: string;
  pageHref: string;
  // L'image de la page, même masquée ; aucune pour une page disparue.
  imageHref: string | undefined;
  reason: string;
  comment: string;
  createdAt: string;
  status: ReportStatus;
  decision: string;
  pageState: PageState;
}

const BUTTONS: Record<ModerationAction, string> = {
  hide: "Masquer la page",
  keep: "Laisser en ligne",
  show: "Remettre en ligne",
};

// Les actions possibles, comme sous un message de l'assistant Tchap : un
// signalement ouvert se tranche ; une décision se défait.
function actionsFor({ status, pageState }: ReportItem): ModerationAction[] {
  if (pageState === "gone") return [];
  if (status === "open") return ["hide", "keep"];
  return pageState === "hidden" ? ["show"] : ["hide"];
}

const INITIAL_STATE: ModerationState = { status: "idle" };

function Outcome({ state }: { state: ModerationState }) {
  const ref = useRef<HTMLDivElement>(null);
  const message = moderationMessage(state);
  useEffect(() => {
    if (state.status !== "idle") ref.current?.focus();
  }, [state]);
  return (
    <div ref={ref} role="status" tabIndex={-1} className="fr-mb-2w">
      {message && (
        <Alert severity={message.severity} small description={message.text} />
      )}
    </div>
  );
}

function ModerationButtons({
  item,
  formAction,
  pending,
}: {
  item: ReportItem;
  formAction: (formData: FormData) => void;
  pending: boolean;
}) {
  const actions = actionsFor(item);
  if (actions.length === 0) return <span>Page absente du site</span>;
  return (
    <form action={formAction} className="fr-btns-group fr-btns-group--sm">
      <input type="hidden" name="reportId" value={item.id} />
      {actions.map((action) => (
        <Button
          key={action}
          type="submit"
          value={action}
          size="small"
          priority={action === "keep" ? "secondary" : "primary"}
          disabled={pending}
          nativeButtonProps={{
            name: "action",
            "aria-label": `${BUTTONS[action]} : ${item.pageLabel}`,
          }}
        >
          {BUTTONS[action]}
        </Button>
      ))}
    </form>
  );
}

// Ouvre l'image en grand dans un nouvel onglet : la page en ligne ne la
// montre plus une fois masquée.
function PageThumbnail({ item }: { item: ReportItem }) {
  if (item.imageHref === undefined) return null;
  return (
    <a
      href={item.imageHref}
      target="_blank"
      rel="noopener"
      title={`Image de la ${item.pageLabel} - nouvelle fenêtre`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- image privée, servie telle quelle par la route admin */}
      <img
        src={item.imageHref}
        alt={`Image de la ${item.pageLabel}`}
        loading="lazy"
        width={96}
        className="fr-responsive-img"
      />
    </a>
  );
}

export function ReportsPanel({
  items,
  caption,
}: {
  items: ReportItem[];
  caption: string;
}) {
  const [state, formAction, pending] = useActionState(moderate, INITIAL_STATE);
  return (
    <>
      <Outcome state={state} />
      {items.length === 0 ? (
        <p>Aucun signalement.</p>
      ) : (
        <Table
          caption={caption}
          headers={["Image", "Page", "Motif", "Reçu le", "Décision", "Action"]}
          data={items.map((item) => [
            <PageThumbnail key="image" item={item} />,
            <a key="page" href={item.pageHref}>
              {item.pageLabel}
            </a>,
            <>
              {item.reason}
              {item.comment !== "" && (
                <blockquote className="fr-text--sm fr-mb-0">
                  « {item.comment} »
                </blockquote>
              )}
            </>,
            item.createdAt,
            item.decision,
            <ModerationButtons
              key="actions"
              item={item}
              formAction={formAction}
              pending={pending}
            />,
          ])}
        />
      )}
    </>
  );
}
