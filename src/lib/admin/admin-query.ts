import { parsePageNumber } from "../page-number";
import { type ReportView, parseReportView } from "./dashboard";

// L'état de la page admin dans son adresse : la vue des signalements et la
// page de chaque tableau.
export interface AdminQuery {
  vue: ReportView;
  signalements: number;
  depots: number;
}

export type AdminSearchParams = Record<string, string | string[] | undefined>;

export function parseAdminQuery(params: AdminSearchParams): AdminQuery {
  return {
    vue: parseReportView(params.vue),
    signalements: parsePageNumber(params.signalements),
    depots: parsePageNumber(params.depots),
  };
}

// L'adresse d'un autre état, ancrée sur le tableau qui change. Les valeurs
// par défaut n'y figurent pas.
export function adminHref(
  { vue, signalements, depots }: AdminQuery,
  anchor: "signalements" | "depots",
): string {
  const params = new URLSearchParams();
  if (vue !== "open") params.set("vue", vue);
  if (signalements > 1) params.set("signalements", String(signalements));
  if (depots > 1) params.set("depots", String(depots));
  const query = params.toString();
  return `/admin${query === "" ? "" : `?${query}`}#${anchor}`;
}

// Nombre de pages d'un tableau, une au moins.
export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

// Lignes à sauter pour la page demandée.
export function sliceOf(page: number, size: number) {
  return { limit: size, offset: (page - 1) * size };
}
