// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { ReportState } from "@/lib/page-report/submit-report";
import { type Mounted, mount, unmount } from "@/test/dom";
import { reportPage } from "@/app/report/actions";
import { ReportForm } from "./report-form";

vi.mock("@/app/report/actions", () => ({ reportPage: vi.fn() }));

let mounted: Mounted;

afterEach(() => {
  unmount(mounted);
  vi.mocked(reportPage).mockReset();
});

async function submit(state: ReportState) {
  vi.mocked(reportPage).mockResolvedValue(state);
  mounted = await mount(
    <ReportForm target={{ notebookId: "CC_A", page: 3 }} />,
  );
  const button = mounted.container.querySelector("button");
  mounted.container
    .querySelector<HTMLInputElement>('input[value="image"]')
    ?.click();
  await act(async () => {
    button?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return mounted.container;
}

it("montre les motifs, le commentaire et le bouton d'envoi", async () => {
  mounted = await mount(
    <ReportForm target={{ notebookId: "CC_A", page: 3 }} />,
  );
  const { container } = mounted;

  const radios = [
    ...container.querySelectorAll<HTMLInputElement>('input[name="reason"]'),
  ];
  expect(radios.map((radio) => [radio.value, radio.required])).toEqual([
    ["transcription", true],
    ["image", true],
    ["content", true],
  ]);
  expect(container.querySelector("textarea")?.maxLength).toBe(1000);
  expect(container.querySelector('[role="status"]')?.textContent).toBe("");
  expect(container.querySelector('button[type="submit"]')?.textContent).toBe(
    "Envoyer le signalement",
  );
});

it("remercie et retire le formulaire une fois le signalement transmis", async () => {
  const container = await submit({ status: "sent" });

  const status = container.querySelector('[role="status"]');
  expect(status?.textContent).toBe("Merci, votre signalement a été transmis.");
  expect(document.activeElement).toBe(status);
  expect(container.querySelector("form")).toBeNull();
  const [[, formData]] = vi.mocked(reportPage).mock.calls;
  expect(formData.get("notebook")).toBe("CC_A");
  expect(formData.get("page")).toBe("3");
  expect(formData.get("reason")).toBe("image");
});

it.each([
  ["busy", "Trop de signalements en même temps. Réessayez dans un instant."],
  ["failed", "Le signalement n’a pas pu être envoyé. Réessayez plus tard."],
  ["invalid", "Ce signalement est incomplet."],
] as const)(
  "annonce l'état %s et garde le formulaire",
  async (status, text) => {
    const container = await submit({ status });

    expect(container.querySelector('[role="status"]')?.textContent).toBe(text);
    expect(container.querySelector("form")).not.toBeNull();
  },
);
