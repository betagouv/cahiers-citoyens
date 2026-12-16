import { configuredMatomo } from "@/lib/matomo";
import { TrackSearch } from "./track-search";

// Une question en langage courant a été posée, et a trouvé quelque chose ou
// non : c'est tout ce que Matomo en sait. Une liste de thème ouverte sans
// question n'en est pas une.
export function QuestionTracking({
  question,
  hasResults,
}: {
  question: string;
  hasResults: boolean;
}) {
  if (question === "" || configuredMatomo() === undefined) return null;
  return (
    <TrackSearch
      report={{ kind: "question", key: question, hasResults, filters: [] }}
    />
  );
}
