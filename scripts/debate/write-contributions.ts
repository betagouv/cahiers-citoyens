import { type SQL, sql } from "drizzle-orm";
import type { Database } from "../../src/db/client";
import {
  debateAnswers,
  debateContributions,
  debateForms,
  debateMeetingReports,
  debateQuestions,
} from "../../src/db/schema";
import type {
  DebateForm,
  DebateQuestion,
  ParsedContribution,
} from "../../src/debate/parsed-contribution";
import { batches } from "../geography/store-geography";

// Une contribution de la démocratie compte jusqu'à 30 réponses : 10 000
// réponses de 3 colonnes restent sous la limite de 65 535 paramètres.
const ANSWER_BATCH_SIZE = 10_000;

function parisTime(timestamp: string): SQL;
function parisTime(timestamp: string | null): SQL | null;
function parisTime(timestamp: string | null): SQL | null {
  if (timestamp === null) return null;
  return sql`${timestamp}::timestamp at time zone 'Europe/Paris'`;
}

// Les réponses ouvertes jointes par un saut de ligne, dans l'ordre des
// colonnes du fichier, dans une configuration de recherche : `simple` pour
// `words`, `french_folded` pour `search`.
function answerVector(
  { answers }: ParsedContribution,
  config: "simple" | "french_folded",
): SQL | null {
  const texts = answers.flatMap(({ text }) => (text === null ? [] : [text]));
  if (texts.length === 0) return null;
  return sql`to_tsvector(${sql.raw(`'${config}'`)}, ${texts.join("\n")})`;
}

// Le formulaire et ses questions, mis à jour s'ils existent déjà.
export async function writeForm(
  db: Database,
  form: DebateForm,
  questions: DebateQuestion[],
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .insert(debateForms)
      .values(form)
      .onConflictDoUpdate({
        target: debateForms.id,
        set: { kind: form.kind, theme: form.theme, title: form.title },
      });
    if (questions.length === 0) return;
    await tx
      .insert(debateQuestions)
      .values(questions)
      .onConflictDoUpdate({
        target: debateQuestions.id,
        set: {
          formId: sql`excluded.form_id`,
          position: sql`excluded.position`,
          title: sql`excluded.title`,
        },
      });
  });
}

// Écrit un lot de contributions avec leurs réponses. Une contribution déjà
// en base est laissée telle quelle : relancer l'import après une coupure
// reprend sans doublon.
export async function writeContributions(
  db: Database,
  contributions: ParsedContribution[],
): Promise<void> {
  if (contributions.length === 0) return;
  await db.transaction(async (tx) => {
    await tx
      .insert(debateContributions)
      .values(
        contributions.map((contribution) => ({
          id: contribution.id,
          formId: contribution.formId,
          reference: contribution.reference,
          title: contribution.title,
          authorId: contribution.authorId,
          authorType: contribution.authorType,
          postalCode: contribution.postalCode,
          departmentCode: contribution.departmentCode,
          createdAt: parisTime(contribution.createdAt),
          publishedAt: parisTime(contribution.publishedAt),
          updatedAt: parisTime(contribution.updatedAt),
          words: answerVector(contribution, "simple"),
          search: answerVector(contribution, "french_folded"),
        })),
      )
      .onConflictDoNothing();
    const answers = contributions.flatMap(({ id, answers }) =>
      answers.map((answer) => ({ contributionId: id, ...answer })),
    );
    for (const batch of batches(answers, ANSWER_BATCH_SIZE)) {
      await tx.insert(debateAnswers).values(batch).onConflictDoNothing();
    }
    const reports = contributions.flatMap(({ id, meetingReport }) =>
      meetingReport === null ? [] : [{ contributionId: id, ...meetingReport }],
    );
    if (reports.length > 0) {
      await tx
        .insert(debateMeetingReports)
        .values(reports)
        .onConflictDoNothing();
    }
  });
}
