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

export function SubmitButton({
  count,
  source,
}: {
  count: PageCountState;
  source?: SearchSource;
}) {
  return (
    <Button
      type="submit"
      size="large"
      className="w-full justify-center xl:w-[19.5rem]"
    >
      {count.status === "loading" && <Spinner />}
      {submitLabel(count, source)}
    </Button>
  );
}
