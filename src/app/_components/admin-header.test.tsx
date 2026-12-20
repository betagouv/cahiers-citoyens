// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { fakeAuthClient } from "@/test/admin-auth-client";
import { click, mount, unmount } from "@/test/dom";
import { AdminHeader } from "./admin-header";

vi.mock("@/lib/admin/auth-client", async () => ({
  authClient: (await import("@/test/admin-auth-client")).fakeAuthClient,
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

function buttonNamed(container: HTMLElement, text: string) {
  return [...container.querySelectorAll("button")].find(
    (button) => button.textContent === text,
  );
}

it("renvoie au site, sans déconnexion quand personne n'est connecté", async () => {
  const mounted = await mount(<AdminHeader brandTop="République Française" />);

  expect(mounted.container.textContent).toContain("Administration");
  expect(mounted.container.querySelector('a[href="/"]')?.textContent).toContain(
    "Retour au site",
  );
  expect(buttonNamed(mounted.container, "Se déconnecter")).toBeUndefined();
  unmount(mounted);
});

it("ferme la session puis ramène à la connexion", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  fakeAuthClient.useSession.mockReturnValue({ data: { user: {} } });
  fakeAuthClient.signOut.mockResolvedValue({
    data: { success: true },
    error: null,
  });
  const mounted = await mount(<AdminHeader brandTop="République Française" />);

  const button = buttonNamed(mounted.container, "Se déconnecter");
  if (button === undefined) throw new Error("pas de déconnexion");
  await click(button);

  expect(fakeAuthClient.signOut).toHaveBeenCalled();
  expect(assign).toHaveBeenCalledWith("/admin/connexion");
  unmount(mounted);
});
