import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type MatomoCommand,
  matomoSettings,
  startTracking,
  trackNavigation,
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

describe("startTracking", () => {
  it("compte la page d'arrivée sans cookie", () => {
    const queue: MatomoCommand[] = [];

    startTracking(queue, {
      scriptUrl: "https://stats.example/matomo.js",
      trackerUrl: "https://stats.example/matomo.php",
      siteId: "7",
    });

    expect(queue).toEqual([
      ["disableCookies"],
      ["setTrackerUrl", "https://stats.example/matomo.php"],
      ["setSiteId", "7"],
      ["enableLinkTracking"],
      ["trackPageView"],
    ]);
  });
});

describe("trackNavigation", () => {
  it("compte la nouvelle page avec sa provenance", () => {
    const queue: MatomoCommand[] = [];

    trackNavigation(queue, {
      referrer: "https://site.example/",
      url: "https://site.example/faq",
      title: "Questions fréquentes | Cahiers citoyens",
    });

    expect(queue).toEqual([
      ["setReferrerUrl", "https://site.example/"],
      ["setCustomUrl", "https://site.example/faq"],
      ["setDocumentTitle", "Questions fréquentes | Cahiers citoyens"],
      ["trackPageView"],
      ["enableLinkTracking"],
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
