import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeRoomRequest } from "@/lib/bot-api/room-store";
import { PUT } from "./route";

vi.mock("@/db/client", () => ({ getDatabase: vi.fn(() => "db") }));
vi.mock("@/lib/bot-api/room-store", () => ({
  writeRoomRequest: vi.fn(async () => "written"),
}));

const TOKEN = "jeton-api-fictif-0123456789";

function put(body: unknown, token = TOKEN): Request {
  return new Request("http://localhost/api/bot/rooms/requests", {
    method: "PUT",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

const REQUEST = {
  status: "accepted",
  roomId: "!nord:matrix.test",
  inviter: "@alice:matrix.test",
  decidedBy: "@admin:matrix.test",
};

beforeEach(() => {
  vi.stubEnv("BOT_API_TOKEN", TOKEN);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(writeRoomRequest).mockClear();
});

it("garde la demande sous la génération du worker et répond 204", async () => {
  const response = await PUT(put({ epoch: 3, ...REQUEST }));

  expect(response.status).toBe(204);
  expect(writeRoomRequest).toHaveBeenCalledWith("db", 3, REQUEST);
});

it("répond 409 à un worker dont la génération est dépassée", async () => {
  vi.mocked(writeRoomRequest).mockResolvedValueOnce("superseded");

  const response = await PUT(put({ epoch: 3, ...REQUEST }));

  expect(response.status).toBe(409);
});

it("refuse un jeton faux ou une décision sans admin, sans toucher la base", async () => {
  const refused = await PUT(put({ epoch: 3, ...REQUEST }, "faux"));
  const noAdmin = await PUT(
    put({ ...REQUEST, epoch: 3, decidedBy: undefined }),
  );

  expect([refused.status, noAdmin.status]).toEqual([401, 400]);
  expect(writeRoomRequest).not.toHaveBeenCalled();
});
