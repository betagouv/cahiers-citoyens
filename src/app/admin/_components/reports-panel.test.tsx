// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { moderate } from "@/app/admin/actions";
import { type Mounted, mount, unmount } from "@/test/dom";
import { type ReportItem, ReportsPanel } from "./reports-panel";

vi.mock("@/app/admin/actions", () => ({ moderate: vi.fn() }));

const item: ReportItem = {
  id: "0b6c1f0e-3c1a-4d2b-9e8f-1a2b3c4d5e6f",
  notebookId: "CC_A",
  place: "Vervins (02)",
  page: 3,
  pageLabel: "Vervins (02), page 3",
  pageHref: "/notebooks/CC_A#page-3",
  imageHref: "/admin/pages/CC_A/3",
  reason: "L’image est illisible",
  comment: "",
  createdAt: "09/12/2026 09:00",
  status: "open",
  decision: "À traiter",
  pageState: "visible",
};

let mounted: Mounted;

afterEach(() => {
  unmount(mounted);
  vi.mocked(moderate).mockReset();
});

it("envoie l'action cliquée et annonce son résultat", async () => {
  vi.mocked(moderate).mockResolvedValue({
    status: "done",
    result: "hidden",
    notebookId: "CC_A",
    page: 3,
    matrixEventId: null,
  });
  mounted = await mount(<ReportsPanel items={[item]} />);
  const { container } = mounted;
  const status = container.querySelector<HTMLElement>('[role="status"]');
  expect(status?.textContent).toBe("");
  expect(container.querySelector(".fr-highlight")).toBeNull();

  await act(async () => {
    container.querySelector<HTMLButtonElement>('button[value="hide"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  const [, formData] = vi.mocked(moderate).mock.calls[0];
  expect(Object.fromEntries(formData)).toEqual({
    reportId: item.id,
    action: "hide",
  });
  expect(status?.textContent).toBe("La page 3 du cahier CC_A est masquée.");
  expect(document.activeElement).toBe(status);
});
