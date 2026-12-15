import { withoutHash } from "@/lib/audience/without-hash";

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

// Les réglages du build : variables lues à la compilation, côté serveur comme
// côté navigateur. Sans elles (en local, en recette), rien n'est mesuré.
export function configuredMatomo(): MatomoSettings | undefined {
  return matomoSettings(
    process.env.NEXT_PUBLIC_MATOMO_URL,
    process.env.NEXT_PUBLIC_MATOMO_SITE_ID,
  );
}

// Sans cookie, la mesure d'audience est exemptée de consentement (CNIL) :
// le site n'affiche donc pas de bandeau. `cleanRequest` passe sur chaque
// requête, y compris celles que matomo.js envoie de lui-même.
export function startTracking(
  queue: MatomoQueue,
  settings: MatomoSettings,
  cleanRequest: (request: string) => string,
) {
  queue.push(["disableCookies"]);
  queue.push(["setTrackerUrl", settings.trackerUrl]);
  queue.push(["setSiteId", settings.siteId]);
  queue.push(["setCustomRequestProcessing", cleanRequest]);
}

const POLL_MS = 100;
const MAX_WAIT_MS = 3000;

// `onRouterTransitionStart` part au début de la navigation : l'adresse et le
// titre de la page d'arrivée ne sont pas encore là, et le titre des pages à
// métadonnées dynamiques (recherche, cahier) arrive en flux après le contenu.
// On attend que l'adresse quitte celle de départ (une redirection compte),
// puis que le titre ne bouge plus. Un titre vide n'est pas encore arrivé. Au
// chargement du site, `from` est vide : seul le titre est attendu.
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
    const settled = page.title !== "" && page.title === lastTitle;
    if ((arrived && settled) || waited >= MAX_WAIT_MS) {
      if (arrived) onSettled(page);
      return;
    }
    lastTitle = arrived ? page.title : undefined;
    waited += POLL_MS;
    setTimeout(poll, POLL_MS);
  }
  setTimeout(poll, POLL_MS);
}
