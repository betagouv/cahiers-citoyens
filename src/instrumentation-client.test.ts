// @vitest-environment happy-dom
import type { Window as HappyDomWindow } from "happy-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

declare global {
  interface Window {
    happyDOM: HappyDomWindow["happyDOM"];
  }
}

async function loadInstrumentation(env: Record<string, string>) {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  vi.resetModules();
  return import("./instrumentation-client");
}

beforeEach(() => {
  // happy-dom ne charge pas de script distant : qu'il ne le signale pas.
  Object.assign(window.happyDOM.settings, {
    handleDisabledFileLoadingAsSuccess: true,
  });
  delete window._paq;
  document.head.innerHTML = "";
  history.replaceState(null, "", "/");
  document.title = "Cahiers citoyens";
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("mesure d'audience", () => {
  it("ne charge rien sans Matomo configuré", async () => {
    const { onRouterTransitionStart } = await loadInstrumentation({
      NEXT_PUBLIC_MATOMO_URL: "",
      NEXT_PUBLIC_MATOMO_SITE_ID: "",
    });
    onRouterTransitionStart("/faq");

    expect(window._paq).toBeUndefined();
    expect(document.querySelector("script")).toBeNull();
  });

  it("charge Matomo et compte chaque nouvelle page", async () => {
    const { onRouterTransitionStart } = await loadInstrumentation({
      NEXT_PUBLIC_MATOMO_URL: "https://stats.example/",
      NEXT_PUBLIC_MATOMO_SITE_ID: "7",
    });

    expect(document.querySelector("script")?.src).toBe(
      "https://stats.example/matomo.js",
    );
    expect(window._paq).toContainEqual(["setSiteId", "7"]);

    // matomo.js chargé remplace la file par son propre objet.
    const tracked: unknown[] = [];
    window._paq = { push: (command) => tracked.push(command) };
    vi.useFakeTimers();
    onRouterTransitionStart("/#footer");
    onRouterTransitionStart("/faq");
    history.pushState(null, "", "/faq");
    document.title = "Questions fréquentes | Cahiers citoyens";
    vi.advanceTimersByTime(1000);

    expect(tracked).toEqual([
      ["setReferrerUrl", `${location.origin}/`],
      ["setCustomUrl", `${location.origin}/faq`],
      ["setDocumentTitle", "Questions fréquentes | Cahiers citoyens"],
      ["trackPageView"],
      ["enableLinkTracking"],
    ]);
  });

  it("compte le retour arrière, où l'adresse change avant le hook", async () => {
    const { onRouterTransitionStart } = await loadInstrumentation({
      NEXT_PUBLIC_MATOMO_URL: "https://stats.example/",
      NEXT_PUBLIC_MATOMO_SITE_ID: "7",
    });
    const tracked: unknown[] = [];
    window._paq = { push: (command) => tracked.push(command) };
    vi.useFakeTimers();

    onRouterTransitionStart("/faq");
    history.pushState(null, "", "/faq");
    vi.advanceTimersByTime(1000);
    tracked.length = 0;
    history.back();
    await vi.waitFor(() => expect(location.pathname).toBe("/"));
    onRouterTransitionStart("/");
    vi.advanceTimersByTime(1000);

    expect(tracked).toContainEqual([
      "setReferrerUrl",
      `${location.origin}/faq`,
    ]);
    expect(tracked).toContainEqual(["setCustomUrl", `${location.origin}/`]);
  });
});
