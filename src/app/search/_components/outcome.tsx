import { Alert } from "@codegouvfr/react-dsfr/Alert";
import type { PassagePage } from "@/lib/search/passage-pages";
import { Passages } from "./passages";

// Les avis de repli, puis les pages trouvées, ou une invitation à reformuler.
export function Outcome({
  question,
  notices,
  pages,
}: {
  question: string;
  notices: readonly string[];
  pages: readonly PassagePage[];
}) {
  return (
    <>
      {notices.map((notice) => (
        <Alert
          key={notice}
          severity="info"
          small
          description={notice}
          className="fr-mb-3w"
        />
      ))}
      {pages.length > 0 ? (
        <Passages pages={pages} />
      ) : (
        <p>
          Aucun passage des cahiers ne répond à « {question} ». Essayez
          d&apos;autres mots, ou une question plus courte.
        </p>
      )}
    </>
  );
}
