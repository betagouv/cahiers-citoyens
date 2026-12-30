"use client";

import { useEffect, useState } from "react";
import { SideMenu } from "@codegouvfr/react-dsfr/SideMenu";

export interface FaqTheme {
  id: string;
  title: string;
}

// Le thème actif est le dernier dont le titre a passé le haut de l'écran
// (à 20 % de la hauteur), ou le premier tant qu'aucun ne l'a passé.
function useActiveTheme(themes: readonly FaqTheme[]) {
  const [activeId, setActiveId] = useState(themes[0]?.id);
  useEffect(() => {
    function update() {
      const threshold = window.innerHeight * 0.2;
      const passed = themes.filter(
        ({ id }) =>
          (document.getElementById(id)?.getBoundingClientRect().top ??
            Infinity) <= threshold,
      );
      setActiveId((passed.at(-1) ?? themes[0])?.id);
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [themes]);
  return activeId;
}

// Le menu latéral collant de la maquette : une ancre par thème.
export function FaqSideMenu({ themes }: { themes: readonly FaqTheme[] }) {
  const activeId = useActiveTheme(themes);
  return (
    <SideMenu
      title="Questions fréquentes"
      burgerMenuButtonText="Thèmes"
      sticky
      items={themes.map(({ id, title }) => ({
        text: title,
        linkProps: { href: `#${id}` },
        isActive: id === activeId,
      }))}
    />
  );
}
