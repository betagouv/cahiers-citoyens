import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deleteAllowedRoom, writeAllowedRoom } from "@/lib/bot-api/room-store";
import { DELETE, PUT } from "./route";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/bot-api/room-store", () => ({
  writeAllowedRoom: vi.fn(async () => "written"),
  deleteAllowedRoom: vi.fn(async () => "written"),
}));

const TOKEN = "jeton-api-fictif-0123456789";

function request(method: string, body: unknown, token = TOKEN): Request {
  return new Request("http://localhost/api/bot/rooms/allowed", {
    method,
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

const ROOM = {
  roomId: "!nord:matrix.test",
  approvedBy: "@admin:matrix.test",
  approvedAt: "2026-12-11T09:30:00.000Z",
  mac: "ONww8uKkUYIEndG/vmKyGYTRsQQ499g7poDYKM+cDwM=",
};

beforeEach(() => {
  vi.stubEnv("BOT_API_TOKEN", TOKEN);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(writeAllowedRoom).mockClear();
  vi.mocked(deleteAllowedRoom).mockClear();
});

it("inscrit le salon scellé par le worker, sous sa génération, et répond 204", async () => {
  const response = await PUT(request("PUT", { epoch: 3, ...ROOM }));

  expect(response.status).toBe(204);
  expect(writeAllowedRoom).toHaveBeenCalledWith("db", 3, ROOM);
});

it("retire un salon et répond 204", async () => {
  const response = await DELETE(
    request("DELETE", { epoch: 3, roomId: "!nord:matrix.test" }),
  );

  expect(response.status).toBe(204);
  expect(deleteAllowedRoom).toHaveBeenCalledWith("db", 3, "!nord:matrix.test");
});

it("répond 409 à un worker dont la génération est dépassée", async () => {
  vi.mocked(writeAllowedRoom).mockResolvedValueOnce("superseded");
  vi.mocked(deleteAllowedRoom).mockResolvedValueOnce("superseded");

  const put = await PUT(request("PUT", { epoch: 3, ...ROOM }));
  const removed = await DELETE(
    request("DELETE", { epoch: 3, roomId: "!nord:matrix.test" }),
  );

  expect([put.status, removed.status]).toEqual([409, 409]);
});

it("refuse un jeton faux ou un salon sans sceau, sans toucher la base", async () => {
  const refused = await PUT(request("PUT", { epoch: 3, ...ROOM }, "faux"));
  const unsealed = await PUT(request("PUT", { ...ROOM, epoch: 3, mac: "" }));
  const noEpoch = await DELETE(
    request("DELETE", { roomId: "!nord:matrix.test" }),
  );

  expect([refused.status, unsealed.status, noEpoch.status]).toEqual([
    401, 400, 400,
  ]);
  expect(writeAllowedRoom).not.toHaveBeenCalled();
  expect(deleteAllowedRoom).not.toHaveBeenCalled();
});
