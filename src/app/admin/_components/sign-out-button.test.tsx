// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { fakeAuthClient } from "@/test/admin-auth-client";
import { click, mount, unmount } from "@/test/dom";
import { SignOutButton } from "./sign-out-button";

vi.mock("@/lib/admin/auth-client", async () => ({
  authClient: (await import("@/test/admin-auth-client")).fakeAuthClient,
}));

it("ferme la session puis ramène à la connexion", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  fakeAuthClient.signOut.mockResolvedValue({
    data: { success: true },
    error: null,
  });
  const mounted = await mount(<SignOutButton />);

  const button = mounted.container.querySelector("button");
  if (button === null) throw new Error("pas de bouton");
  await click(button);

  expect(fakeAuthClient.signOut).toHaveBeenCalled();
  expect(assign).toHaveBeenCalledWith("/admin/connexion");
  unmount(mounted);
  vi.unstubAllGlobals();
});
