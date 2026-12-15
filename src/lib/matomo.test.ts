import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type MatomoCommand,
  configuredMatomo,
  matomoSettings,
  startTracking,
  whenPageSettled,
} from "./matomo";

describe("matomoSettings", () => {
  it("ne mesure rien sans adresse ou sans site", () => {
    expect(matomoSettings(undefined, "7")).toBeUndefined();
    expect(matomoSettings("https://stats.example/", "")).toBeUndefined();
  });

  it("déduit le script et le point de collecte de l'adresse", () => {
    expect(matomoSettings("https://stats.example", "7")).toEqual({
      scriptUrl: "https://stats.example/matomo.js",
      trackerUrl: "https://stats.example/matomo.php",
      siteId: "7",
    });
  });
});

describe("configuredMatomo", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("lit les réglages du build", () => {
    vi.stubEnv("NEXT_PUBLIC_MATOMO_URL", "");
    expect(configuredMatomo()).toBeUndefined();

    vi.stubEnv("NEXT_PUBLIC_MATOMO_URL", "https://stats.example/");
    vi.stubEnv("NEXT_PUBLIC_MATOMO_SITE_ID", "7");
    expect(configuredMatomo()?.siteId).toBe("7");
  });
});

describe("startTracking", () => {
  it("règle le suivi sans cookie ni page vue, requêtes nettoyées", () => {
    const queue: MatomoCommand[] = [];
    function cleanRequest(request: string) {
      return request;
    }

    startTracking(
      queue,
      {
        scriptUrl: "https://stats.example/matomo.js",
        trackerUrl: "https://stats.example/matomo.php",
        siteId: "7",
      },
      cleanRequest,
    );

    expect(queue).toEqual([
      ["disableCookies"],
      ["setTrackerUrl", "https://stats.example/matomo.php"],
      ["setSiteId", "7"],
      ["setCustomRequestProcessing", cleanRequest],
    ]);
  });
});

describe("whenPageSettled", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function browser(url: string, title: string) {
    const page = { url, title };
    const settled = vi.fn();
    whenPageSettled("https://site.example/", () => ({ ...page }), settled);
    return { page, settled };
  }

  it("attend que le titre de la nouvelle page cesse de changer", () => {
    const { page, settled } = browser("https://site.example/", "Accueil");

    vi.advanceTimersByTime(300);
    page.url = "https://site.example/search?q=eau";
    page.title = "Cahiers citoyens";
    vi.advanceTimersByTime(100);
    page.title = "Recherche « eau » | Cahiers citoyens";
    vi.advanceTimersByTime(100);
    expect(settled).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(settled).toHaveBeenCalledExactlyOnceWith({
      url: "https://site.example/search?q=eau",
      title: "Recherche « eau » | Cahiers citoyens",
    });
  });

  it("attend un titre au chargement du site, sans page de départ", () => {
    const page = { url: "https://site.example/", title: "" };
    const settled = vi.fn();
    whenPageSettled("", () => ({ ...page }), settled);

    vi.advanceTimersByTime(500);
    expect(settled).not.toHaveBeenCalled();
    page.title = "Cahiers citoyens";
    vi.advanceTimersByTime(200);

    expect(settled).toHaveBeenCalledExactlyOnceWith(page);
  });

  it("compte la page au bout de 3 s si son titre change sans cesse", () => {
    const { page, settled } = browser("https://site.example/faq", "");
    const ticker = setInterval(() => (page.title += "."), 100);

    vi.advanceTimersByTime(3000);
    expect(settled).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    clearInterval(ticker);

    expect(settled).toHaveBeenCalledOnce();
  });

  it("ne compte pas une navigation restée sur la page de départ", () => {
    const { page, settled } = browser("https://site.example/", "Accueil");

    page.url = "https://site.example/#content";
    vi.advanceTimersByTime(10_000);

    expect(settled).not.toHaveBeenCalled();
  });
});
