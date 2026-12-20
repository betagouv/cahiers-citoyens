import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../db/client";
import {
  parseReportView,
  readDailyPublications,
  readOverview,
  readPending,
  readRecentDeliveries,
  readReports,
} from "./dashboard";

const fake = await vi.hoisted(async () => {
  const { createFakePostgres } = await import("../../test/fake-postgres");
  return createFakePostgres();
});
vi.mock("postgres", () => ({ default: fake.connect }));

const db = createDatabase("postgres://test/app");
const ID = "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f";
const CREATED = new Date("2026-12-08T09:00:00Z");
const HANDLED = new Date("2026-12-09T10:00:00Z");

const ERROR_LIST = [
  {
    notebook: "CC_A",
    file: "CC_A.json",
    page: 3,
    code: "missing-field",
    message: "Champ manquant : texte",
  },
];
const ERRORS = JSON.stringify(ERROR_LIST);

const REPORTS_SQL = `select "reports"."id", "reports"."notebook_id", "reports"."page", "notebooks"."municipality_name", "notebooks"."department_code", "reports"."reason", "reports"."comment", "reports"."created_at", "reports"."status", "reports"."handled_by", "reports"."handled_at", case when "pages"."number" is null or "notebooks"."status" <> 'published' then 'gone' when "pages"."hidden_at" is null then 'visible' else 'hidden' end from "reports" inner join "notebooks" on "notebooks"."id" = "reports"."notebook_id" left join "pages" on ("pages"."notebook_id" = "reports"."notebook_id" and "pages"."number" = "reports"."page") where "reports"."status" = $1 order by "reports"."created_at" desc, "reports"."id" desc limit $2 offset $3`;

beforeEach(() => {
  fake.reset();
});

describe("readOverview", () => {
  it("compte les cahiers, les pages et les signalements", async () => {
    // La requête des signalements part la première : `readReportCounts`
    // l'envoie dès son appel.
    fake.reply([["3", "7"]], [["12", "1"]], [["340", "2"]], [["9", "2"]]);

    await expect(readOverview(db)).resolves.toEqual({
      publishedNotebooks: 12,
      withdrawnNotebooks: 1,
      visiblePages: 340,
      hiddenPages: 2,
      openReports: 3,
      handledReports: 7,
      deliveries: 9,
      troubledDeliveries: 2,
    });
    expect(fake.queries).toEqual([
      {
        sql: `select count(*) filter (where "reports"."status" = $1), count(*) filter (where "reports"."status" <> $2) from "reports"`,
        params: ["open", "open"],
      },
      {
        sql: `select count(*) filter (where "notebooks"."status" = $1), count(*) filter (where "notebooks"."status" = $2) from "notebooks"`,
        params: ["published", "withdrawn"],
      },
      {
        sql: `select count(*) filter (where "pages"."hidden_at" is null), count(*) filter (where "pages"."hidden_at" is not null) from "pages" inner join "notebooks" on "notebooks"."id" = "pages"."notebook_id" where "notebooks"."status" = $1`,
        params: ["published"],
      },
      {
        sql: `select count(*), count(*) filter (where "deliveries"."status" in ($1, $2)) from "deliveries"`,
        params: ["rejected", "failed"],
      },
    ]);
  });
});

describe("readPending", () => {
  const since = new Date("2026-12-03T10:00:00Z");

  it("lit le plus ancien signalement ouvert, les dépôts refusés récents et la dernière publication", async () => {
    fake.reply(
      [[CREATED.toISOString()]],
      [["2"]],
      [["lot-07.zip", HANDLED.toISOString(), 4, 1, 2]],
    );

    await expect(readPending(db, since)).resolves.toEqual({
      oldestOpenReport: CREATED,
      recentTroubled: 2,
      lastApplied: {
        name: "lot-07.zip",
        appliedAt: HANDLED,
        publishedCount: 4,
        replacedCount: 1,
        unchangedCount: 2,
      },
    });
    expect(fake.queries).toEqual([
      {
        sql: `select "created_at" from "reports" where "reports"."status" = $1 order by "reports"."created_at" asc limit $2`,
        params: ["open", 1],
      },
      {
        sql: `select count(*) from "deliveries" where ("deliveries"."status" in ($1, $2) and "deliveries"."received_at" >= $3)`,
        params: ["rejected", "failed", since.toISOString()],
      },
      {
        sql: `select "name", "applied_at", "published_count", "replaced_count", "unchanged_count" from "deliveries" where ("deliveries"."status" = $1 and "deliveries"."applied_at" is not null) order by "deliveries"."applied_at" desc limit $2`,
        params: ["applied", 1],
      },
    ]);
  });

  it("rend des vides quand rien n'attend", async () => {
    fake.reply([], [["0"]], []);

    await expect(readPending(db, since)).resolves.toEqual({
      oldestOpenReport: null,
      recentTroubled: 0,
      lastApplied: null,
    });
  });
});

describe("readDailyPublications", () => {
  it("compte par jour les cahiers nouveaux et remplacés", async () => {
    const since = new Date("2026-11-10T00:00:00Z");
    fake.reply([["2026-12-01", "4", "1"]]);

    await expect(readDailyPublications(db, since)).resolves.toEqual([
      { day: "2026-12-01", created: 4, replaced: 1 },
    ]);
    expect(fake.queries[0]).toEqual({
      sql: `select to_char("created_at" at time zone 'Europe/Paris', 'YYYY-MM-DD'), count(*) filter (where "notebook_versions"."version" = $1), count(*) filter (where "notebook_versions"."version" <> $2) from "notebook_versions" where "notebook_versions"."created_at" >= $3 group by to_char("notebook_versions"."created_at" at time zone 'Europe/Paris', 'YYYY-MM-DD') order by to_char("notebook_versions"."created_at" at time zone 'Europe/Paris', 'YYYY-MM-DD')`,
      params: [1, 1, since.toISOString()],
    });
  });
});

describe("readRecentDeliveries", () => {
  it("liste les derniers dépôts, le plus récent d'abord", async () => {
    fake.reply([
      [7, "lot-07.zip", "rejected", CREATED.toISOString(), 0, 0, 0, ERRORS],
    ]);

    await expect(
      readRecentDeliveries(db, { limit: 20, offset: 40 }),
    ).resolves.toEqual([
      {
        id: 7,
        name: "lot-07.zip",
        status: "rejected",
        receivedAt: CREATED,
        publishedCount: 0,
        replacedCount: 0,
        unchangedCount: 0,
        errors: ERROR_LIST,
      },
    ]);
    expect(fake.queries[0]).toEqual({
      sql: `select "id", "name", "status", "received_at", "published_count", "replaced_count", "unchanged_count", "errors" from "deliveries" order by "deliveries"."received_at" desc, "deliveries"."id" desc limit $1 offset $2`,
      params: [20, 40],
    });
  });
});

describe("readReports", () => {
  const row = [
    ID,
    "CC_A",
    3,
    "Vervins",
    "02",
    "content",
    "Nom complet visible.",
    CREATED.toISOString(),
    "hidden",
    "page-admin",
    HANDLED.toISOString(),
    "hidden",
  ];

  it("liste les signalements à traiter, le plus récent d'abord", async () => {
    fake.reply([row]);

    await expect(
      readReports(db, "open", { limit: 50, offset: 50 }),
    ).resolves.toEqual([
      {
        id: ID,
        notebookId: "CC_A",
        page: 3,
        municipalityName: "Vervins",
        departmentCode: "02",
        reason: "content",
        comment: "Nom complet visible.",
        createdAt: CREATED,
        status: "hidden",
        handledBy: "page-admin",
        handledAt: HANDLED,
        pageState: "hidden",
      },
    ]);
    expect(fake.queries[0]).toEqual({
      sql: REPORTS_SQL,
      params: ["open", 50, 50],
    });
  });

  it("liste l'historique, la dernière décision d'abord", async () => {
    await readReports(db, "handled", { limit: 50, offset: 100 });

    expect(fake.queries[0]).toEqual({
      sql: `select "reports"."id", "reports"."notebook_id", "reports"."page", "notebooks"."municipality_name", "notebooks"."department_code", "reports"."reason", "reports"."comment", "reports"."created_at", "reports"."status", "reports"."handled_by", "reports"."handled_at", case when "pages"."number" is null or "notebooks"."status" <> 'published' then 'gone' when "pages"."hidden_at" is null then 'visible' else 'hidden' end from "reports" inner join "notebooks" on "notebooks"."id" = "reports"."notebook_id" left join "pages" on ("pages"."notebook_id" = "reports"."notebook_id" and "pages"."number" = "reports"."page") where "reports"."status" <> $1 order by "reports"."handled_at" desc, "reports"."id" desc limit $2 offset $3`,
      params: ["open", 50, 100],
    });
  });
});

describe("parseReportView", () => {
  it.each([
    ["handled", "handled"],
    ["open", "open"],
    [undefined, "open"],
    [["handled"], "open"],
  ])("lit %j comme %s", (value, expected) => {
    expect(parseReportView(value)).toBe(expected);
  });
});
