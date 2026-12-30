"use client";

import { useSyncExternalStore } from "react";
import { Share, type ShareProps } from "@codegouvfr/react-dsfr/Share";

function subscribe() {
  return () => {};
}

function shareLinks(title: string, url: string | null) {
  const encodedUrl = encodeURIComponent(url ?? "");
  const encodedTitle = encodeURIComponent(title);
  const targets: [ShareProps.Type, string][] = [
    ["facebook", `https://www.facebook.com/sharer.php?u=${encodedUrl}`],
    [
      "twitter-x",
      `https://twitter.com/intent/post?url=${encodedUrl}&text=${encodedTitle}`,
    ],
    [
      "linkedin",
      `https://www.linkedin.com/shareArticle?url=${encodedUrl}&title=${encodedTitle}`,
    ],
    ["mail", `mailto:?subject=${encodedTitle}&body=${encodedUrl}`],
  ];
  return targets.map(([type, href]): ShareProps.Button => ({
    type,
    linkProps: { href: url === null ? "#" : href },
    disabled: url === null,
  }));
}

// Le bloc « Partager la page » du DSFR. L'adresse de la page n'est connue
// que du navigateur : rendus côté serveur, les liens restent désactivés.
export function PageShare({ title }: { title: string }) {
  const url = useSyncExternalStore(
    subscribe,
    () => window.location.href,
    () => null,
  );
  const [first, ...others] = shareLinks(title, url);
  return (
    <Share
      className="fr-mb-0"
      buttons={[
        first,
        ...others,
        {
          type: "copy",
          buttonProps: {
            onClick: () =>
              void navigator.clipboard.writeText(window.location.href),
          },
        },
      ]}
    />
  );
}
