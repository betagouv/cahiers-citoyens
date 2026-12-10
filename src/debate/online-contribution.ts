import {
  authorType,
  columnIndex,
  optionalText,
  optionalTimestamp,
  requiredTimestamp,
} from "./fields";
import type {
  ContributionReader,
  DebateForm,
  DebateQuestion,
  ParsedAnswer,
} from "./parsed-contribution";
import { placeFromZipCode } from "./place";

export const ONLINE_CONTRIBUTION_FORMS: readonly DebateForm[] = [
  {
    id: "democratie-et-citoyennete",
    kind: "online_contribution",
    theme: "democracy_and_citizenship",
    title: "La démocratie et la citoyenneté",
  },
  {
    id: "la-fiscalite-et-les-depenses-publiques",
    kind: "online_contribution",
    theme: "taxes_and_public_spending",
    title: "La fiscalité et les dépenses publiques",
  },
  {
    id: "la-transition-ecologique",
    kind: "online_contribution",
    theme: "ecological_transition",
    title: "La transition écologique",
  },
  {
    id: "organisation-de-letat-et-des-services-publics",
    kind: "online_contribution",
    theme: "state_and_public_services",
    title: "L'organisation de l'État et des services publics",
  },
];

// Questions à choix unique des contributions en ligne (« Oui », « Non »,
// « Je ne sais pas »…) : leur réponse va dans `choices`, pas dans le texte
// cherché par mot-clé. Relevées dans l'export, où toutes les autres colonnes
// sont des saisies libres.
export const CLOSED_QUESTION_IDS: ReadonlySet<string> = new Set([
  "UXVlc3Rpb246MTA4",
  "UXVlc3Rpb246MTEx",
  "UXVlc3Rpb246MTE0",
  "UXVlc3Rpb246MTE3",
  "UXVlc3Rpb246MTIw",
  "UXVlc3Rpb246MTI0",
  "UXVlc3Rpb246MTM4",
  "UXVlc3Rpb246MTQ2",
  "UXVlc3Rpb246MTQ4",
  "UXVlc3Rpb246MTUy",
  "UXVlc3Rpb246MTU0",
  "UXVlc3Rpb246MTcw",
  "UXVlc3Rpb246MjA0",
  "UXVlc3Rpb246MTc1",
  "UXVlc3Rpb246MTc2",
  "UXVlc3Rpb246MTgw",
  "UXVlc3Rpb246MTgx",
  "UXVlc3Rpb246MTg0",
  "UXVlc3Rpb246MTg2",
]);

// « QUXVlc3Rpb246MTA3 - En qui faites-vous… » : le « Q » ajouté par l'export,
// l'identifiant de la plateforme, puis l'intitulé.
const QUESTION_COLUMN = /^Q(\S+) - ([\s\S]+)$/;

interface QuestionColumn extends DebateQuestion {
  index: number;
}

function questionColumns(header: string[], formId: string): QuestionColumn[] {
  const columns: QuestionColumn[] = [];
  header.forEach((name, index) => {
    const match = QUESTION_COLUMN.exec(name);
    if (match === null) return;
    columns.push({
      id: match[1],
      formId,
      position: columns.length + 1,
      title: match[2].trim(),
      index,
    });
  });
  return columns;
}

function answer(questionId: string, raw: string): ParsedAnswer | null {
  const value = optionalText(raw);
  if (value === null) return null;
  return CLOSED_QUESTION_IDS.has(questionId)
    ? { questionId, text: null, choices: [value] }
    : { questionId, text: value, choices: [] };
}

export function onlineContributionReader(
  header: string[],
  formId: string,
  departments: ReadonlySet<string>,
): ContributionReader {
  function at(name: string): number {
    return columnIndex(header, name);
  }
  const id = at("id");
  const reference = at("reference");
  const title = at("title");
  const createdAt = at("createdAt");
  const publishedAt = at("publishedAt");
  const updatedAt = at("updatedAt");
  const trashed = at("trashed");
  const authorId = at("authorId");
  const author = at("authorType");
  const zipCode = at("authorZipCode");
  const columns = questionColumns(header, formId);

  return {
    questions: columns.map(({ id, position, title }) => ({
      id,
      formId,
      position,
      title,
    })),
    // Une contribution mise à la corbeille n'est pas importée.
    parse(row) {
      if (row[trashed] === "true") return null;
      return {
        id: row[id],
        formId,
        reference: optionalText(row[reference]),
        title: optionalText(row[title]),
        authorId: optionalText(row[authorId]),
        authorType: authorType(row[author]),
        ...placeFromZipCode(row[zipCode], departments),
        createdAt: requiredTimestamp(row[createdAt], "createdAt"),
        publishedAt: optionalTimestamp(row[publishedAt], "publishedAt"),
        updatedAt: optionalTimestamp(row[updatedAt], "updatedAt"),
        answers: columns
          .map((column) => answer(column.id, row[column.index]))
          .filter((parsed) => parsed !== null),
        meetingReport: null,
      };
    },
  };
}
