import { beforeEach, expect, it, vi } from "vitest";
import { getAdminPageImage } from "@/lib/admin/admin-page-image";
import { openObject } from "@/lib/s3-storage";
import { GET } from "./route";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/admin/admin-page-image", () => ({ getAdminPageImage: vi.fn() }));
vi.mock("@/lib/s3-storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/s3-storage")>()),
  openObject: vi.fn(),
}));

function request() {
  return GET(new Request("http://localhost/admin/pages/CC_A/3"), {
    params: Promise.resolve({ id: "CC_A", page: "3" }),
  });
}

beforeEach(() => {
  vi.mocked(getAdminPageImage).mockReset();
  vi.mocked(openObject).mockReset();
});

it("sert l'image d'une page, même masquée, sans cache", async () => {
  vi.mocked(getAdminPageImage).mockResolvedValue({
    key: "notebooks/CC_A/v2/3.png",
    contentType: "image/png",
  });
  vi.mocked(openObject).mockResolvedValue({
    body: new Response("png").body ?? new ReadableStream(),
    contentLength: 3,
    etag: undefined,
  });

  const response = await request();

  expect(getAdminPageImage).toHaveBeenCalledWith("db", "CC_A", "3");
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("image/png");
  expect(response.headers.get("cache-control")).toBe("no-store");
  await expect(response.text()).resolves.toBe("png");
});

it("répond 404 sans cache pour une page inconnue", async () => {
  vi.mocked(getAdminPageImage).mockResolvedValue(undefined);

  const response = await request();

  expect(response.status).toBe(404);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(openObject).not.toHaveBeenCalled();
});
