import {
  type MatomoQueue,
  matomoSettings,
  startTracking,
  trackNavigation,
  whenPageSettled,
  withoutHash,
} from "@/lib/matomo";

declare global {
  interface Window {
    _paq?: MatomoQueue;
  }
}

// Variables lues au build : sans elles (en local, en recette), rien n'est
// mesuré.
const settings = matomoSettings(
  process.env.NEXT_PUBLIC_MATOMO_URL,
  process.env.NEXT_PUBLIC_MATOMO_SITE_ID,
);

// Une fois chargé, matomo.js remplace la file `window._paq` par son propre
// objet : la relire à chaque envoi, sans la garder en variable.
function matomo() {
  return (window._paq ??= []);
}

if (settings) {
  startTracking(matomo(), settings);
  const script = document.createElement("script");
  script.async = true;
  script.src = settings.scriptUrl;
  document.head.append(script);
}

// Au retour arrière, l'adresse a déjà changé quand le hook part : la page de
// provenance est la dernière comptée, pas `location.href`.
let lastPage = location.href;

export function onRouterTransitionStart(url: string) {
  if (!settings) return;
  const referrer = lastPage;
  // Une ancre de la même page (`#page-3`) n'est pas une nouvelle page.
  if (withoutHash(new URL(url, referrer).href) === withoutHash(referrer))
    return;
  whenPageSettled(
    referrer,
    () => ({ url: location.href, title: document.title }),
    (page) => {
      lastPage = page.url;
      trackNavigation(matomo(), { referrer, ...page });
    },
  );
}
