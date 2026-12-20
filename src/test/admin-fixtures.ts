import type {
  DeliveryRow,
  Overview,
  Pending,
  ReportRow,
} from "@/lib/admin/dashboard";

// Données fictives des pages d'administration.

export const OVERVIEW: Overview = {
  publishedNotebooks: 1200,
  withdrawnNotebooks: 1,
  visiblePages: 34000,
  hiddenPages: 2,
  openReports: 1,
  handledReports: 3,
  deliveries: 45,
  troubledDeliveries: 4,
};

export const PENDING: Pending = {
  oldestOpenReport: new Date("2026-12-08T08:00:00Z"),
  recentTroubled: 2,
  lastApplied: {
    name: "lot-07.zip",
    appliedAt: new Date("2026-12-09T14:17:00Z"),
    publishedCount: 4,
    replacedCount: 1,
    unchangedCount: 2,
  },
};

export const APPLIED: DeliveryRow = {
  id: 7,
  name: "lot-07.zip",
  status: "applied",
  receivedAt: new Date("2026-12-09T10:00:00Z"),
  publishedCount: 4,
  replacedCount: 1,
  unchangedCount: 2,
  errors: [],
};

export const REJECTED: DeliveryRow = {
  ...APPLIED,
  id: 8,
  name: "lot-08.zip",
  status: "rejected",
  errors: [
    {
      notebook: "CC_A",
      file: "CC_A.json",
      page: 3,
      code: "missing-field",
      message: "Champ manquant : texte",
    },
    ...Array.from({ length: 51 }, () => ({
      code: "empty-delivery" as const,
      message: "Dépôt vide",
    })),
  ],
};

export const OPEN_REPORT: ReportRow = {
  id: "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
  notebookId: "CC_A",
  page: 3,
  municipalityName: "Vervins",
  departmentCode: "02",
  reason: "content",
  comment: "Un nom complet.",
  createdAt: new Date("2026-12-09T08:00:00Z"),
  status: "open",
  handledBy: null,
  handledAt: null,
  pageState: "visible",
};

export const HANDLED_REPORTS: ReportRow[] = [
  {
    ...OPEN_REPORT,
    id: "1b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
    comment: "",
    status: "hidden",
    handledBy: "page-admin",
    handledAt: new Date("2026-12-09T09:00:00Z"),
    pageState: "hidden",
  },
  {
    ...OPEN_REPORT,
    id: "2b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
    notebookId: "CC_B",
    municipalityName: null,
    status: "kept",
    handledBy: "@modo:exemple.test",
    handledAt: new Date("2026-12-09T09:30:00Z"),
    pageState: "visible",
  },
  {
    ...OPEN_REPORT,
    id: "3b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
    status: "kept",
    handledBy: "@modo:exemple.test",
    handledAt: new Date("2026-12-09T09:30:00Z"),
    pageState: "gone",
  },
];
