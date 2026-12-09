"use client";

import { useRouter } from "next/navigation";
import { SegmentedControl } from "@codegouvfr/react-dsfr/SegmentedControl";
import type { ReaderDisplay } from "@/lib/page-search/search-params";

// « Une page par écran » ou « Pages à la suite » : choisir un affichage
// ouvre son lien, qui garde le lieu, le mot-clé et le cahier.
export function DisplayControl({
  current,
  hrefs,
}: {
  current: ReaderDisplay;
  hrefs: Record<ReaderDisplay, string>;
}) {
  const router = useRouter();
  function segment(display: ReaderDisplay, label: string) {
    return {
      label,
      nativeInputProps: {
        value: display,
        checked: display === current,
        onChange: () => router.push(hrefs[display]),
      },
    };
  }
  return (
    <SegmentedControl
      small
      hideLegend
      legend="Affichage des pages"
      name="display"
      segments={[
        segment("single", "Une page par écran"),
        segment("continuous", "Pages à la suite"),
      ]}
    />
  );
}
