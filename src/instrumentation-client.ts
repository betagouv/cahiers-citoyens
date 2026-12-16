import { matomo, pageTracker, readPage } from "@/lib/audience/browser-tracker";
import { cleanRequest } from "@/lib/audience/clean-request";
import { withoutHash } from "@/lib/audience/without-hash";
import { configuredMatomo, startTracking, whenPageSettled } from "@/lib/matomo";

const settings = configuredMatomo();

if (settings) {
  startTracking(matomo(), settings, (request) =>
    cleanRequest(request, location.origin),
  );
  const script = document.createElement("script");
  script.async = true;
  script.src = settings.scriptUrl;
  document.head.append(script);
  whenPageSettled("", readPage, pageTracker().enterPage);
}

export function onRouterTransitionStart(url: string) {
  if (!settings) return;
  const tracker = pageTracker();
  // Au retour arrière, l'adresse a déjà changé quand le hook part : la page de
  // provenance est la dernière suivie, pas `location.href`.
  const from = tracker.leftUrl(readPage);
  // Une ancre de la même page (`#page-3`) n'est pas une nouvelle page.
  if (withoutHash(new URL(url, from).href) === withoutHash(from)) return;
  whenPageSettled(from, readPage, tracker.enterPage);
}
