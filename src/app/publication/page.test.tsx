import { describe, expect, it, vi } from "vitest";
import type { OnlineDepartment } from "@/lib/departments";
import type { OnlineMunicipality } from "@/lib/online-municipalities";
import { renderToHtml } from "@/test/render";
import {
  OnlineMunicipalities,
  OnlineMunicipalitiesFallback,
  OnlineMunicipalitiesView,
} from "./_components/online-municipalities";
import PublicationPage, { metadata } from "./page";

const map = vi.hoisted(() => {
  const received: unknown[] = [];
  return { received };
});

// La carte, client et WebGL, a son propre test : on garde ce qu'elle reçoit.
vi.mock("@/app/_components/department-map", () => ({
  DepartmentMap: ({ departments }: { departments: unknown }) => {
    map.received.push(departments);
    return null;
  },
}));

vi.mock("next/server", () => ({ connection: async () => undefined }));

const DEPARTMENTS: OnlineDepartment[] = [
  { code: "04", name: "Alpes-de-Haute-Provence", notebookCount: 12 },
  { code: "25", name: "Doubs", notebookCount: 1018 },
  { code: "971", name: "Guadeloupe", notebookCount: 0 },
];

function municipality(name: string, n: number): OnlineMunicipality {
  return {
    inseeCode: String(25000 + n).padStart(5, "0"),
    name,
    departmentCode: "25",
    departmentName: "Doubs",
    notebookCount: n,
  };
}

const MUNICIPALITIES = Array.from({ length: 12 }, (_, i) =>
  municipality(`Commune ${String(i + 1).padStart(2, "0")}`, i + 1),
);

const db = vi.hoisted(() => ({ fail: false }));

vi.mock("@/lib/online-departments", () => ({
  listOnlineDepartments: async () => {
    if (db.fail) throw new Error("base injoignable");
    return DEPARTMENTS;
  },
}));

vi.mock("@/lib/online-municipalities", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listOnlineMunicipalities: async () => MUNICIPALITIES,
}));

vi.mock("@/lib/debate-search/debate-departments", () => ({
  countDebateByDepartment: async () => ({}),
}));

function text(html: string): string {
  return html.replaceAll(/[\u00a0\u202f]/g, " ");
}

function cells(html: string): string[] {
  // Le texte d'une cellule, ou celui de son lien.
  return [...html.matchAll(/<td[^>]*>(?:<a[^>]*>)?([^<]*)/g)].map(
    (match) => match[1],
  );
}

describe("page Publication", () => {
  it("titre la page et son fil d'Ariane", async () => {
    const html = await renderToHtml(
      <PublicationPage
        params={Promise.resolve({})}
        searchParams={Promise.resolve({})}
      />,
    );

    expect(metadata).toEqual({ title: "Publication des cahiers citoyens" });
    expect(html).toContain("Publication des cahiers citoyens</h1>");
    expect(html).toContain("Les communes qui ont mis leurs cahiers en ligne");
  });

  it("résume, liste la première page et propose le CSV", async () => {
    map.received.length = 0;
    const html = text(
      await renderToHtml(
        await OnlineMunicipalities({ searchParams: Promise.resolve({}) }),
      ),
    );

    expect(html).toContain(
      "1 030 cahiers en ligne dans 2 départements et les outre-mer",
    );
    expect(html).toContain("Communes dont les cahiers sont en ligne");
    expect(cells(html).slice(0, 3)).toEqual(["Commune 01", "Doubs (25)", "1"]);
    expect(cells(html)).toHaveLength(30);
    expect(html).toMatch(/href="\/search\?place=25001"[^>]*>Commune 01</);
    expect(html).toMatch(
      /href="\/publication\/communes-en-ligne\.csv"[^>]*>Télécharger la liste \(CSV\)</,
    );
    expect(html).toContain('href="/publication?page=2"');
    expect(map.received).toEqual([DEPARTMENTS]);
  });

  it("affiche la page demandée", async () => {
    const html = await renderToHtml(
      await OnlineMunicipalities({
        searchParams: Promise.resolve({ page: "2" }),
      }),
    );

    expect(cells(html).filter((_, i) => i % 3 === 0)).toEqual([
      "Commune 11",
      "Commune 12",
    ]);
    expect(html).toMatch(/href="\/publication"[^>]*>1</);
  });

  it("annonce le chargement en gardant la place de la carte", async () => {
    const html = await renderToHtml(<OnlineMunicipalitiesFallback />);

    expect(html).toContain('role="status"');
    expect(html).toContain("Chargement des communes en ligne…");
  });

  it("dit que la liste est indisponible sans base", async () => {
    db.fail = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const html = await renderToHtml(
        await OnlineMunicipalities({ searchParams: Promise.resolve({}) }),
      );

      expect(html).toContain("momentanément indisponible");
      expect(html).not.toContain("<table");
      expect(log).toHaveBeenCalledOnce();
    } finally {
      db.fail = false;
      log.mockRestore();
    }
  });

  it("n'affiche ni tableau ni CSV sans commune en ligne", async () => {
    const html = await renderToHtml(
      <OnlineMunicipalitiesView departments={[]} municipalities={[]} />,
    );

    expect(html).toContain("Aucun cahier n’est encore en ligne.");
    expect(html).not.toContain("<table");
    expect(html).not.toContain("CSV");
  });
});
