import { and, asc, count, eq, inArray } from "drizzle-orm";
import { cache } from "react";
import { getSearchDatabase } from "@/db/client";
import {
  debateAnswers,
  debateContributions,
  debateForms,
  debateMeetingReports,
  debateQuestions,
  departments,
} from "@/db/schema";
import type { AuthorType, DebateTheme, FormKind } from "@/debate/contribution";
import type { PlaceCodes } from "@/lib/page-search/place-codes";
import type { DebateSource } from "@/lib/page-search/search-source";
import { debateContainsKeyword, debateFrom, debateIn } from "./debate-in";

export interface DebateAnswer {
  question: string;
  text: string | null;
  choices: string[];
}

export interface DebateHit {
  id: string;
  reference: string | null;
  formKind: FormKind;
  // Thème du formulaire ; ceux du compte rendu pour une réunion.
  themes: DebateTheme[];
  authorType: AuthorType | null;
  postalCode: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  createdAt: Date;
  // Jour de la réunion d'un compte rendu (`2019-02-25`), s'il est connu.
  meetingDate: string | null;
  answers: DebateAnswer[];
}

function matching(
  place: PlaceCodes | undefined,
  keyword: string,
  source: DebateSource | undefined,
) {
  return and(
    debateIn(place),
    keyword === "" ? undefined : debateContainsKeyword(keyword),
    debateFrom(source),
  );
}

// Mis en cache le temps d'une requête : la liste, ses étiquettes de source et
// la mesure d'audience le lisent. Sans source, contributions et comptes rendus.
export const countContributions = cache(
  async (
    place: PlaceCodes | undefined,
    keyword: string,
    source?: DebateSource,
  ): Promise<number> => {
    const [row] = await getSearchDatabase()
      .select({ total: count() })
      .from(debateContributions)
      .where(matching(place, keyword, source));
    return row.total;
  },
);

async function listAnswers(
  ids: string[],
): Promise<Map<string, DebateAnswer[]>> {
  const rows = await getSearchDatabase()
    .select({
      contributionId: debateAnswers.contributionId,
      question: debateQuestions.title,
      text: debateAnswers.text,
      choices: debateAnswers.choices,
    })
    .from(debateAnswers)
    .innerJoin(
      debateQuestions,
      eq(debateQuestions.id, debateAnswers.questionId),
    )
    .where(inArray(debateAnswers.contributionId, ids))
    .orderBy(asc(debateQuestions.position));
  const answers = new Map<string, DebateAnswer[]>();
  for (const { contributionId, ...answer } of rows) {
    answers.set(contributionId, [
      ...(answers.get(contributionId) ?? []),
      answer,
    ]);
  }
  return answers;
}

export interface ContributionWindow {
  source?: DebateSource;
  // Rang de la première contribution, à partir de 0.
  offset: number;
  limit: number;
}

// Les contributions du lieu qui contiennent le mot-clé, de la plus ancienne
// à la plus récente, avec leurs réponses dans l'ordre du formulaire.
export async function listContributions(
  place: PlaceCodes | undefined,
  keyword: string,
  { source, offset, limit }: ContributionWindow,
): Promise<DebateHit[]> {
  const rows = await getSearchDatabase()
    .select({
      id: debateContributions.id,
      reference: debateContributions.reference,
      formKind: debateForms.kind,
      formTheme: debateForms.theme,
      meetingThemes: debateMeetingReports.themes,
      authorType: debateContributions.authorType,
      postalCode: debateContributions.postalCode,
      departmentCode: debateContributions.departmentCode,
      departmentName: departments.name,
      createdAt: debateContributions.createdAt,
      meetingDate: debateMeetingReports.meetingDate,
    })
    .from(debateContributions)
    .innerJoin(debateForms, eq(debateForms.id, debateContributions.formId))
    .leftJoin(
      debateMeetingReports,
      eq(debateMeetingReports.contributionId, debateContributions.id),
    )
    .leftJoin(
      departments,
      eq(departments.code, debateContributions.departmentCode),
    )
    .where(matching(place, keyword, source))
    .orderBy(asc(debateContributions.createdAt), asc(debateContributions.id))
    .limit(limit)
    .offset(offset);
  if (rows.length === 0) return [];
  const answers = await listAnswers(rows.map(({ id }) => id));
  return rows.map(({ formTheme, meetingThemes, ...row }) => ({
    ...row,
    themes: formTheme === null ? (meetingThemes ?? []) : [formTheme],
    answers: answers.get(row.id) ?? [],
  }));
}
