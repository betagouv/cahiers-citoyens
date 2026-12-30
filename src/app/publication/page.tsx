import type { Metadata } from "next";
import { Suspense } from "react";
import LocationFrance from "@codegouvfr/react-dsfr/picto/LocationFrance";
import { EditorialHeader } from "@/app/_components/editorial-header";
import {
  OnlineMunicipalities,
  OnlineMunicipalitiesFallback,
} from "./_components/online-municipalities";

const TITLE = "Publication des cahiers citoyens";

export const metadata: Metadata = { title: TITLE };

export default function PublicationPage({
  searchParams,
}: PageProps<"/publication">) {
  return (
    <>
      <EditorialHeader
        title={TITLE}
        currentPageLabel="Les communes qui ont mis leurs cahiers en ligne"
        updatedOn="30 décembre 2026"
        column="start"
        pictogram={<LocationFrance color="brown-opera" fontSize="5rem" />}
        breadcrumbSegments={[]}
      />
      <Suspense fallback={<OnlineMunicipalitiesFallback />}>
        <OnlineMunicipalities searchParams={searchParams} />
      </Suspense>
    </>
  );
}
