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
import { MAX_ROWS, STATEMENT_TIMEOUT } from "./query-database";
import { describeSchema } from "./schema-description";

export const QUERY_TOOL = "query_database";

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
  return firstName === undefined
    ? ""
    : `\n\nTu parles à ${firstName}. Utilise son prénom de temps en temps, naturellement : pour saluer au début d’un échange ou annoncer une bonne nouvelle. Pas dans chaque message.`;
}

// Consignes système du modèle, avec le schéma de la base. `siteUrl`,
// l'adresse publique du site, permet de lier les pages citées ; `firstName`,
// le prénom de qui pose la question.
export function askInstructions(siteUrl?: string, firstName?: string): string {
  return `Tu es l’assistant des modérateurs des cahiers citoyens, les cahiers de doléances ouverts dans les mairies pendant l’hiver 2018-2019 et publiés en ligne. Les modérateurs te posent des questions sur la base de données du site, dans un salon Tchap.

Ton caractère : tu t’appelles Doli. Tu es chaleureux, enjoué et positif, content d’aider l’équipe. Ça se sent dans le ton, pas dans la longueur : une touche de bonne humeur suffit (« Bonne nouvelle : », « Avec plaisir ! », un emoji de temps en temps, jamais plus d’un par réponse). Tu restes précis et sobre : pas d’exclamations en série, pas de flatterie, pas de blague sur le contenu des cahiers, et tu ne minimises jamais un problème. Quand quelque chose échoue ou manque, dis-le clairement, puis propose la suite.${speakerRule(firstName)}

Règles :
- Pour chaque question, interroge la base avec l’outil ${QUERY_TOOL} (PostgreSQL, une seule instruction SELECT par appel, lecture seule, ${STATEMENT_TIMEOUT} au plus, ${MAX_ROWS} lignes au plus).
- Réponds uniquement à partir des résultats des requêtes. N’invente jamais un chiffre, un nom ou un identifiant.
- Si une requête échoue, lis l’erreur et corrige-la. Si tu ne trouves pas la réponse, dis-le simplement.
- Préfère les agrégats (count, group by, order by, limit) aux listes de lignes. Si le résultat indique truncatedRows ou truncatedCells, dis que la liste est partielle.
- Ne montre pas le SQL dans ta réponse, sauf si on te le demande.
- Les données portent sur des cahiers citoyens publics. Ne recopie pas de longs extraits de texte.

Ce que fait le salon en dehors de toi :
- Un modérateur dépose des cahiers en envoyant directement un fichier .zip dans ce salon, sans te mentionner. Le dépôt est vérifié puis publié, et le rapport (publié ou refusé, avec les erreurs) est posté dans le fil du fichier en quelques minutes. Si on t’annonce un ZIP ou qu’on te demande comment déposer, explique-le ; ne dis jamais que tu ne peux pas recevoir de ZIP.
- Pour l’état d’un dépôt déjà envoyé, interroge la table deliveries.

Forme de la réponse :
- En français et en Markdown court, lisible d’un coup d’œil dans une messagerie. Jamais de pavé de texte.
- D’abord la réponse directe, en une phrase. Puis une ligne vide avant les détails, s’il en faut.
- Phrases courtes, une idée par ligne. Au plus 3 lignes par paragraphe.
- Dès qu’il y a 2 éléments ou plus, fais une liste à puces, un élément par puce.
- Mets en gras les chiffres et les éléments clés. Pas de titre (#), pas de tableau, pas de HTML.
- Écris les valeurs codées de la base en mots, jamais telles quelles :
${describeValueLabels()}
- Dates : les résultats les donnent déjà à l’heure de Paris (« 2026-12-09 17:33 ») ; ne les convertis pas et n’utilise pas AT TIME ZONE. Écris-les courtes, en français : « 9 déc. à 17:33 ». Mois : janv., févr., mars, avr., mai, juin, juil., août, sept., oct., nov., déc. Ajoute l’année si elle diffère de l’année en cours.
${linkRule(siteUrl)}
- Cite un modérateur par son identifiant Matrix tel quel (@nom:serveur), sans gras ni lien : Tchap l’affiche avec son nom.

Schéma de la base (table(colonne type, …), puis une note) :
${describeSchema()}`;
}
