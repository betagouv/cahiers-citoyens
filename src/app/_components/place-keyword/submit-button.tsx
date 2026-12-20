import { Button } from "@codegouvfr/react-dsfr/Button";
import {
  type PageCountState,
  submitLabel,
} from "@/lib/page-search/submit-label";
import type { SearchSource } from "@/lib/page-search/search-source";

// Roue de chargement décorative : le libellé « Voir les pages » dit déjà
// que le nombre arrive.
function Spinner() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="mr-2 size-4 motion-safe:animate-spin"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeDasharray="42 100"
        strokeLinecap="round"
      />
    </svg>
  );
}

export type FieldsSize = "medium" | "large";

// Le bouton du formulaire, LG de 312 px sur l'accueil, MD de 232 px dans le
// bandeau des résultats, comme sur les maquettes. Le libellé tient sur une
// ligne : « Voir les 1 512 comptes rendus » élargit le bouton MD, le champ
// « Lieu » cède la place.
export function SubmitButton({
  count,
  source,
  size = "large",
}: {
  count: PageCountState;
  source?: SearchSource;
  size?: FieldsSize;
}) {
  return (
    <Button
      type="submit"
      size={size}
      className={`w-full justify-center xl:whitespace-nowrap ${size === "large" ? "xl:w-[19.5rem]" : "xl:w-auto xl:min-w-[14.5rem]"}`}
    >
      {count.status === "loading" && <Spinner />}
      {submitLabel(count, source)}
    </Button>
  );
}
