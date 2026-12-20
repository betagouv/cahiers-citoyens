"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert } from "@codegouvfr/react-dsfr/Alert";
import { Button } from "@codegouvfr/react-dsfr/Button";
import type { FrIconClassName } from "@codegouvfr/react-dsfr";
import { moderate } from "@/app/admin/actions";
import type { PageState } from "@/lib/admin/dashboard";
import type { ModerationAction } from "@/lib/admin/moderate-report";
import {
  type ModerationState,
  moderationMessage,
} from "@/lib/admin/moderation-message";
import type { ReportStatus } from "@/lib/page-report/page-report";
import { BOX } from "./admin-styles";

// Un signalement prêt à afficher : les libellés et les dates sont formatés
// côté serveur.
export interface ReportItem {
  id: string;
  notebookId: string;
  // « Vervins (02) », ou « Cahier CC_A » quand la commune manque.
  place: string;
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

const ICONS = {
  hide: "fr-icon-eye-off-line",
  keep: "fr-icon-check-line",
  show: "fr-icon-eye-line",
} as const satisfies Record<ModerationAction, FrIconClassName>;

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
  if (actions.length === 0) {
    return <p className="fr-hint-text fr-mb-0">Page absente du site</p>;
  }
  return (
    <form action={formAction}>
      <input type="hidden" name="reportId" value={item.id} />
      <ul className="fr-btns-group fr-btns-group--icon-left fr-mb-0">
        {actions.map((action) => (
          <li key={action}>
            <Button
              type="submit"
              value={action}
              iconId={ICONS[action]}
              priority={action === "keep" ? "secondary" : "primary"}
              disabled={pending}
              nativeButtonProps={{
                name: "action",
                "aria-label": `${BUTTONS[action]} : ${item.pageLabel}`,
              }}
            >
              {BUTTONS[action]}
            </Button>
          </li>
        ))}
      </ul>
      <p className="fr-hint-text fr-mb-0 text-center">Tchap sera prévenu</p>
    </form>
  );
}

// La vignette ouvre l'image en grand dans un nouvel onglet : la page en
// ligne ne la montre plus une fois masquée.
function PageThumbnail({ item }: { item: ReportItem }) {
  if (item.imageHref === undefined) {
    return (
      <div className="fr-hint-text flex h-[9.5rem] w-28 items-center justify-center border border-solid border-[var(--border-default-grey)] p-2 text-center">
        Page absente
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- image privée, servie telle quelle par la route admin
    <img
      src={item.imageHref}
      alt={`Image : ${item.pageLabel}`}
      loading="lazy"
      className="h-[9.5rem] w-28 border border-solid border-[var(--border-default-grey)] object-cover object-top"
    />
  );
}

function ReportDetails({ item }: { item: ReportItem }) {
  return (
    <div>
      <p className="fr-mb-0">
        <a href={item.pageHref} className="fr-link">
          <strong>{item.place}</strong> · cahier {item.notebookId} · page{" "}
          {item.page}
        </a>
      </p>
      <p className="fr-hint-text fr-mb-0">
        Signalé le {item.createdAt} · motif : {item.reason.toLowerCase()}
      </p>
      {item.status !== "open" && (
        <p className="fr-text--sm fr-mb-0 fr-mt-1w">{item.decision}</p>
      )}
      {item.comment !== "" && (
        <div className="fr-highlight fr-my-2w fr-ml-0">
          <p className="fr-text--md">« {item.comment} »</p>
        </div>
      )}
      {item.imageHref !== undefined && (
        <a
          href={item.imageHref}
          target="_blank"
          rel="noopener"
          title={`Voir l’image en grand : ${item.pageLabel} - nouvelle fenêtre`}
          className="fr-link fr-link--sm fr-mt-1w inline-block"
        >
          Voir la page en grand
        </a>
      )}
    </div>
  );
}

export function ReportsPanel({ items }: { items: ReportItem[] }) {
  const [state, formAction, pending] = useActionState(moderate, INITIAL_STATE);
  return (
    <>
      <Outcome state={state} />
      {items.length === 0 ? (
        <p>Aucun signalement.</p>
      ) : (
        <ul className="fr-raw-list">
          {items.map((item) => (
            <li
              key={item.id}
              className={`${BOX} fr-mb-2w grid grid-cols-1 items-start gap-6 !p-5 md:grid-cols-[7rem_1fr_14rem]`}
            >
              <PageThumbnail item={item} />
              <ReportDetails item={item} />
              <ModerationButtons
                item={item}
                formAction={formAction}
                pending={pending}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
