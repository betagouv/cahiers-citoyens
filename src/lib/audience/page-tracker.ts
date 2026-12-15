import type { MatomoCommand } from "@/lib/matomo";
import { publicAddress } from "./public-address";
import { publicTitle } from "./public-title";
import { searchMode } from "./search-mode";
import {
  type SearchReport,
  eventCommands,
  siteSearchCommand,
} from "./search-report";
import { withoutHash } from "./without-hash";

// La page telle que le navigateur la donne, saisie comprise.
export interface BrowserPage {
  url: string;
  title: string;
}

interface CurrentPage {
  url: string;
  // Sa page vue, ou la recherche interne qui en tient lieu, est partie.
  counted: boolean;
}

export interface PageTracker {
  // Idempotent : la même page annoncée deux fois compte une fois.
  enterPage(page: BrowserPage): void;
  reportSearch(page: BrowserPage, report: SearchReport): void;
  // L'adresse brute de la page quittée : la dernière suivie, ou celle que
  // donne `read`, suivie alors, si le visiteur part avant tout suivi.
  leftUrl(read: () => BrowserPage): string;
}

// Décide ce que Matomo reçoit, page après page. Une page de recherche par
// mot-clé attend le rapport du serveur : son nombre de résultats arrive en
// flux, et `trackSiteSearch` remplace sa page vue. Quittée avant (recherche
// en échec ou trop lente), elle compte comme une page vue ordinaire.
export function createPageTracker(
  push: (command: MatomoCommand) => void,
  site: { origin: string; referrer: () => string },
): PageTracker {
  let current: CurrentPage | undefined;
  const reportedSearches = new Set<string>();

  function count(page: CurrentPage, command: MatomoCommand) {
    if (page.counted) return;
    push(command);
    page.counted = true;
  }

  function enter({ url, title }: BrowserPage): CurrentPage {
    if (
      current !== undefined &&
      withoutHash(current.url) === withoutHash(url)
    ) {
      return current;
    }
    if (current !== undefined) count(current, ["trackPageView"]);
    const referrer = current?.url ?? site.referrer();
    push(["setReferrerUrl", publicAddress(referrer, site.origin)]);
    push(["setCustomUrl", publicAddress(url, site.origin)]);
    push(["setDocumentTitle", publicTitle(url, title) || "Cahiers citoyens"]);
    const page = { url, counted: false };
    if (searchMode(url) !== "keyword") count(page, ["trackPageView"]);
    // Les liens de la nouvelle page n'existaient pas au premier appel.
    push(["enableLinkTracking"]);
    current = page;
    return page;
  }

  return {
    enterPage: (page) => void enter(page),
    reportSearch(page, report) {
      const entered = enter(page);
      const isNew = !reportedSearches.has(report.key);
      reportedSearches.add(report.key);
      const siteSearch = isNew ? siteSearchCommand(report) : undefined;
      count(entered, siteSearch ?? ["trackPageView"]);
      if (isNew) for (const command of eventCommands(report)) push(command);
    },
    leftUrl: (read) => (current ?? enter(read())).url,
  };
}
