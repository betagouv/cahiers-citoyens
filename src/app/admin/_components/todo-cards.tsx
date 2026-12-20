import { Button } from "@codegouvfr/react-dsfr/Button";
import type { Overview, Pending } from "@/lib/admin/dashboard";
import {
  elapsedDays,
  formatDayMonth,
  formatTime,
  plural,
} from "@/lib/admin/labels";
import { formatNumber } from "@/lib/format";
import { RAISED } from "./admin-styles";

type Tone = "error" | "warning" | "success";

interface Todo {
  tone: Tone;
  badge: string;
  figure: string;
  label: string;
  detail: string;
  action: { label: string; href: string };
  priority: "primary" | "secondary" | "tertiary";
}

function TodoCard({ todo }: { todo: Todo }) {
  return (
    <div className="fr-col-12 fr-col-md-4">
      <div
        className={`${RAISED} h-full p-6`}
        style={{ borderTop: `4px solid var(--border-plain-${todo.tone})` }}
      >
        <p className={`fr-badge fr-badge--sm fr-badge--${todo.tone} fr-mb-1w`}>
          {todo.badge}
        </p>
        <p className="fr-h2 fr-mb-1v">
          {todo.figure}{" "}
          <span className="fr-text--lg fr-text--bold">{todo.label}</span>
        </p>
        <p className="fr-text--sm fr-mb-2w">{todo.detail}</p>
        <Button
          size="small"
          priority={todo.priority}
          iconId="fr-icon-arrow-right-line"
          iconPosition="right"
          linkProps={{ href: todo.action.href }}
        >
          {todo.action.label}
        </Button>
      </div>
    </div>
  );
}

function reportsTodo(open: number, oldest: Date | null, now: Date): Todo {
  return {
    tone: open > 0 ? "error" : "success",
    badge: open > 0 ? "À traiter" : "À jour",
    figure: formatNumber(open),
    label: open > 1 ? "signalements" : "signalement",
    detail:
      oldest === null
        ? "Aucun signalement n’attend de décision."
        : `Le plus ancien attend depuis ${elapsedDays(oldest, now)}.`,
    action: { label: "Traiter les signalements", href: "/admin/signalements" },
    priority: "primary",
  };
}

function deliveriesTodo(overview: Overview, recent: number): Todo {
  return {
    tone: recent > 0 ? "warning" : "success",
    badge: recent > 0 ? "À vérifier" : "À jour",
    figure: formatNumber(recent),
    label: recent > 1 ? "dépôts refusés" : "dépôt refusé",
    detail: `Ces 7 derniers jours. ${formatNumber(overview.troubledDeliveries)} en tout sur ${plural(overview.deliveries, "dépôt reçu", "dépôts reçus")}.`,
    action: { label: "Voir les erreurs", href: "/admin/depots" },
    priority: "secondary",
  };
}

function publicationTodo({ lastApplied }: Pending): Todo {
  const action = { label: "Historique des dépôts", href: "/admin/depots" };
  if (lastApplied === null) {
    return {
      tone: "success",
      badge: "Dernière publication",
      figure: "Aucune",
      label: "publication",
      detail: "Aucun dépôt n’a encore été publié.",
      action,
      priority: "tertiary",
    };
  }
  return {
    tone: "success",
    badge: "Dernière publication",
    figure: formatDayMonth(lastApplied.appliedAt),
    label: `à ${formatTime(lastApplied.appliedAt)}`,
    detail: [
      lastApplied.name,
      plural(lastApplied.publishedCount, "nouveau", "nouveaux"),
      plural(lastApplied.replacedCount, "remplacé", "remplacés"),
      plural(lastApplied.unchangedCount, "inchangé", "inchangés"),
    ].join(" · "),
    action,
    priority: "tertiary",
  };
}

// Les trois cartes qui chevauchent le bandeau : ce qui attend l'équipe.
export function TodoCards({
  overview,
  pending,
  now,
}: {
  overview: Overview;
  pending: Pending;
  now: Date;
}) {
  const todos = [
    reportsTodo(overview.openReports, pending.oldestOpenReport, now),
    deliveriesTodo(overview, pending.recentTroubled),
    publicationTodo(pending),
  ];
  return (
    <div className="fr-container relative -mt-14">
      <div className="fr-grid-row fr-grid-row--gutters">
        {todos.map((todo) => (
          <TodoCard key={todo.badge + todo.label} todo={todo} />
        ))}
      </div>
    </div>
  );
}
