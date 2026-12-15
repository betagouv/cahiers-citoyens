import type { MatomoQueue } from "@/lib/matomo";
import { type BrowserPage, createPageTracker } from "./page-tracker";
import { publicTitle } from "./public-title";

declare global {
  interface Window {
    _paq?: MatomoQueue;
  }
}

// Une fois chargé, matomo.js remplace la file `window._paq` par son propre
// objet : la relire à chaque envoi, sans la garder en variable.
export function matomo(): MatomoQueue {
  return (window._paq ??= []);
}

// Titre vide tant qu'il n'est pas sûr : `whenPageSettled` attend alors.
export function readPage(): BrowserPage {
  return {
    url: location.href,
    title: publicTitle(location.href, document.title),
  };
}

let tracker: ReturnType<typeof createPageTracker> | undefined;

// Le suivi de l'onglet, partagé par `instrumentation-client.ts` et les pages
// de recherche. Créé au premier appel : le serveur charge aussi ce module, en
// rendant les composants client.
export function pageTracker() {
  return (tracker ??= createPageTracker((command) => matomo().push(command), {
    origin: location.origin,
    referrer: () => document.referrer,
  }));
}
