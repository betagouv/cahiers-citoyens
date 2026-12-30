"use client";

import { useSelectedLayoutSegments } from "next/navigation";
import { MainNavigation } from "@codegouvfr/react-dsfr/MainNavigation";
import { UNDERSTANDING_PAGES } from "@/app/understanding/understanding-pages";

const NAVIGATION_ITEMS = [
  { text: "Accueil", href: "/", segment: undefined },
  {
    text: "Comprendre les cahiers",
    segment: "understanding",
    menu: UNDERSTANDING_PAGES,
  },
  {
    text: "Publication des cahiers",
    href: "/publication",
    segment: "publication",
  },
  { text: "Questions fréquentes", href: "/faq", segment: "faq" },
] as const;

// Les segments résolus par le routeur, et non `usePathname()` : ils sont
// connus au build, même sous `/notebooks/[id]`, donc ne suspendent pas avec
// Cache Components ; et sur un cahier inconnu, réécrit par `src/proxy.ts`
// vers la page 404, ils ne désignent aucune rubrique côté serveur comme côté
// navigateur.
export function HeaderNavigation() {
  const [segment, subSegment] = useSelectedLayoutSegments();
  return (
    <MainNavigation
      id="fr-header-main-navigation"
      items={NAVIGATION_ITEMS.map((item) => {
        const isActive = segment === item.segment;
        if ("menu" in item) {
          return {
            text: item.text,
            isActive,
            menuLinks: item.menu.map((page) => ({
              text: page.title,
              linkProps: { href: `/understanding/${page.slug}` },
              isActive: isActive && subSegment === page.slug,
            })),
          };
        }
        return { text: item.text, linkProps: { href: item.href }, isActive };
      })}
    />
  );
}
