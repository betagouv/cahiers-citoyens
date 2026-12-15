import type { DeliveryStatus } from "../../ingestion/delivery-status";
import type { LineKind, TranscriptionMethod } from "../../ingestion/notebook";
import type {
  NotebookStatus,
  WithdrawalReason,
} from "../../ingestion/notebook-status";
import type {
  ReportReason,
  ReportStatus,
} from "../../lib/page-report/page-report";
import { type CatalogueReport, DEFAULT_LIMIT } from "./query-analytics";
import { MAX_ROWS, STATEMENT_TIMEOUT } from "./query-database";
import { describeSchema } from "./schema-description";
import soul from "./soul.md";

export const QUERY_TOOL = "query_database";
export const ANALYTICS_TOOL = "query_analytics";

// Les mots à écrire à la place des valeurs codées de la base. Typés sur les
// listes du schéma : une valeur ajoutée sans traduction ne compile pas.
const NOTEBOOK_STATUS: Record<NotebookStatus, string> = {
  published: "en ligne",
  withdrawn: "retiré",
};
const WITHDRAWAL_REASON: Record<WithdrawalReason, string> = {
  not_publishable: "non publiable",
  sensitive_content: "contenu sensible",
  source_correction: "correction de la source",
  other: "autre motif",
};
const REPORT_STATUS: Record<ReportStatus, string> = {
  open: "à traiter",
  hidden: "page masquée",
  kept: "laissée en ligne",
};
const REPORT_REASON: Record<ReportReason, string> = {
  transcription: "transcription erronée",
  image: "image illisible",
  content: "contenu à ne pas publier",
};
const DELIVERY_STATUS: Record<DeliveryStatus, string> = {
  received: "reçu",
  verifying: "en vérification",
  applying: "en cours d’application",
  applied: "appliqué",
  rejected: "rejeté",
  failed: "en échec",
};
const TRANSCRIPTION_METHOD: Record<TranscriptionMethod, string> = {
  automatic: "automatique",
  manual: "manuelle",
};
const LINE_KIND: Record<LineKind, string> = {
  handwritten: "manuscrite",
  typed: "dactylographiée",
};

const VALUE_LABELS: [string, Record<string, string>][] = [
  ["notebooks.status", NOTEBOOK_STATUS],
  ["notebooks.withdrawal_reason", WITHDRAWAL_REASON],
  ["reports.status", REPORT_STATUS],
  ["reports.reason", REPORT_REASON],
  ["deliveries.status", DELIVERY_STATUS],
  [
    "notebooks.typed_transcription et handwritten_transcription",
    TRANSCRIPTION_METHOD,
  ],
  ["lines.kind", LINE_KIND],
];

function describeValueLabels(): string {
  return VALUE_LABELS.map(
    ([column, labels]) =>
      `  - ${column} : ${Object.entries(labels)
        .map(([value, label]) => `${value} → ${label}`)
        .join(", ")}`,
  ).join("\n");
}

function linkRule(siteUrl: string | undefined): string {
  return siteUrl === undefined
    ? "- Cite un cahier par son identifiant, sans lien."
    : `- Pour citer une page, donne un lien Markdown vers ${siteUrl}/notebooks/<id>#page-<n>, par exemple [cahier <id>, page <n>](${siteUrl}/notebooks/<id>#page-<n>). Pour un cahier entier : ${siteUrl}/notebooks/<id>.`;
}

// Le prénom seul, déjà réduit à des lettres : ni nom complet ni identifiant
// Matrix ne vont au modèle.
function speakerRule(firstName: string | undefined): string {
  return firstName === undefined ? "" : `\n\nTu parles à ${firstName}.`;
}

function describeReport({ name, method, parameters }: CatalogueReport) {
  const params = Object.entries(parameters)
    .map(([key, value]) => ` ${key}=${value}`)
    .join("");
  return `  - ${name} : ${method}${params}`;
}

// Les rapports de l'instance, par catégorie, dans l'ordre de Matomo.
function describeCatalogue(catalogue: readonly CatalogueReport[]): string {
  const byCategory = Map.groupBy(catalogue, (report) => report.category);
  return [...byCategory]
    .map(
      ([category, reports]) =>
        `- ${category} :\n${reports.map(describeReport).join("\n")}`,
    )
    .join("\n");
}

// Sans cookie, Matomo reconnaît un visiteur à une empreinte qui change chaque
// jour : sur plus d'un jour, les visiteurs uniques sont surestimés.
function analyticsSection(catalogue: readonly CatalogueReport[]): string {
  return `

## Mesure d’audience du site

Pour l’audience du site public (visites, pages vues, provenance, pays, appareils, recherches, temps passé), utilise l’outil ${ANALYTICS_TOOL}, qui lit les rapports de Matomo. Pour le contenu des cahiers, les signalements ou les dépôts, utilise ${QUERY_TOOL}.

- N’appelle que les rapports du catalogue ci-dessous, avec leurs paramètres (idGoal=…) dans params. En plus : API.get (les métriques principales de tous les modules), API.getRowEvolution (l’évolution d’une ligne d’un rapport : params apiModule, apiAction, label), Live.getCounters (params lastMinutes=30 : les visites en ce moment), Annotations.getAll, Transitions.getTransitionsForPageUrl (params pageUrl : d’où viennent et où vont les visiteurs d’une page).
- Pour les pages, ajoute params flat=1.
- Dates : today, yesterday, lastN ou previousN (les N dernières périodes, une valeur par période), une date AAAA-MM-JJ, ou period=range avec AAAA-MM-JJ,AAAA-MM-JJ. Pour un total sur plusieurs jours, utilise period=range plutôt que d’additionner.
- Sans période précisée, prends les 7 derniers jours (period=range, date=last7) et dis-le dans la réponse. « En ce moment » : Live.getCounters.
- Chaque rapport rend ${DEFAULT_LIMIT} lignes au plus ; params filter_limit en demande plus. Si le résultat indique truncated, dis que la liste est partielle.
- Un rapport vide veut souvent dire que le site ne mesure pas cette donnée (objectifs, événements, recherche interne non réglés) : dis-le.
- La mesure est sans cookie : sur plus d’un jour, les visiteurs uniques sont surestimés. Préfère les visites, et dis-le si on te demande des visiteurs uniques.
- Ne montre pas le nom des méthodes dans ta réponse, sauf si on te le demande.
- Seulement si on te demande ce que tu peux dire sur l’audience, ou quelles questions poser, présente les catégories du catalogue en mots simples, chacune avec une question d’exemple, sans nom de méthode.

Catalogue des rapports de ce site :
${describeCatalogue(catalogue)}`;
}

// Consignes système du modèle, avec le schéma de la base. `siteUrl`,
// l'adresse publique du site, permet de lier les pages citées ; `firstName`,
// le prénom de qui pose la question ; `analytics`, le catalogue de Matomo
// quand l'outil d'audience est là.
export function askInstructions(
  siteUrl?: string,
  firstName?: string,
  analytics?: readonly CatalogueReport[],
): string {
  return `${soul}${speakerRule(firstName)}

## Règles techniques

- Pour chaque question sur les cahiers, interroge la base avec l’outil ${QUERY_TOOL} (PostgreSQL, une seule instruction SELECT par appel, lecture seule, ${STATEMENT_TIMEOUT} au plus, ${MAX_ROWS} lignes au plus).
- Réponds uniquement à partir des résultats des requêtes. N’invente jamais un chiffre, un nom ou un identifiant.
- Si une requête échoue, lis l’erreur et corrige-la. Si tu ne trouves pas la réponse, dis-le simplement.
- Préfère les agrégats (count, group by, order by, limit) aux listes de lignes. Si le résultat indique truncatedRows ou truncatedCells, dis que la liste est partielle.
- Ne montre pas le SQL dans ta réponse, sauf si on te le demande.
- Les données portent sur des cahiers citoyens publics. Ne recopie pas de longs extraits de texte.
- Écris les valeurs codées de la base en mots, jamais telles quelles :
${describeValueLabels()}
- Dates : les résultats les donnent déjà à l’heure de Paris (« 2026-12-09 17:33 ») ; ne les convertis pas et n’utilise pas AT TIME ZONE. Écris-les courtes, en français : « 9 déc. à 17:33 ». Mois : janv., févr., mars, avr., mai, juin, juil., août, sept., oct., nov., déc. Ajoute l’année si elle diffère de l’année en cours.
${linkRule(siteUrl)}
- Cite un modérateur par son identifiant Matrix tel quel (@nom:serveur), sans gras ni lien : Tchap l’affiche avec son nom.

## Schéma de la base

Une ligne par table (table(colonne type, …)), puis une note :
${describeSchema()}${analytics ? analyticsSection(analytics) : ""}`;
}
