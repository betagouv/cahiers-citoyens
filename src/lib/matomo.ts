export type MatomoCommand = [string, ...unknown[]];

export interface MatomoQueue {
  push(command: MatomoCommand): unknown;
}

export interface MatomoSettings {
  scriptUrl: string;
  trackerUrl: string;
  siteId: string;
}

export function matomoSettings(
  url: string | undefined,
  siteId: string | undefined,
): MatomoSettings | undefined {
  if (!url || !siteId) return undefined;
  const base = url.endsWith("/") ? url : `${url}/`;
  return {
    scriptUrl: `${base}matomo.js`,
    trackerUrl: `${base}matomo.php`,
    siteId,
  };
}

// Sans cookie, la mesure d'audience est exemptée de consentement (CNIL) :
// le site n'affiche donc pas de bandeau.
export function startTracking(queue: MatomoQueue, settings: MatomoSettings) {
  queue.push(["disableCookies"]);
  queue.push(["setTrackerUrl", settings.trackerUrl]);
  queue.push(["setSiteId", settings.siteId]);
  queue.push(["enableLinkTracking"]);
  queue.push(["trackPageView"]);
}

export function trackNavigation(
  queue: MatomoQueue,
  page: { referrer: string; url: string; title: string },
) {
  queue.push(["setReferrerUrl", page.referrer]);
  queue.push(["setCustomUrl", page.url]);
  queue.push(["setDocumentTitle", page.title]);
  queue.push(["trackPageView"]);
  // Les liens de la nouvelle page n'existaient pas au premier appel.
  queue.push(["enableLinkTracking"]);
}

const POLL_MS = 100;
const MAX_WAIT_MS = 3000;

// `onRouterTransitionStart` part au début de la navigation : l'adresse et le
// titre de la page d'arrivée ne sont pas encore là, et le titre des pages à
// métadonnées dynamiques (recherche, cahier) arrive en flux après le contenu.
// On attend que l'adresse quitte celle de départ (une redirection compte),
// puis que le titre ne bouge plus.
export function whenPageSettled(
  from: string,
  read: () => { url: string; title: string },
  onSettled: (page: { url: string; title: string }) => void,
) {
  let waited = 0;
  let lastTitle: string | undefined;
  function poll() {
    const page = read();
    const arrived = withoutHash(page.url) !== withoutHash(from);
    if ((arrived && page.title === lastTitle) || waited >= MAX_WAIT_MS) {
      if (arrived) onSettled(page);
      return;
    }
    lastTitle = arrived ? page.title : undefined;
    waited += POLL_MS;
    setTimeout(poll, POLL_MS);
  }
  setTimeout(poll, POLL_MS);
}

export function withoutHash(url: string) {
  const hash = url.indexOf("#");
  return hash === -1 ? url : url.slice(0, hash);
}
