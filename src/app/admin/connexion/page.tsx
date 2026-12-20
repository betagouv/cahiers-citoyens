import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { parseAdminAccess, safeReturnPath } from "@/lib/admin/admin-auth";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = {
  title: "Connexion - Administration",
  robots: { index: false, follow: false },
};

async function Form({
  searchParams,
}: Pick<PageProps<"/admin/connexion">, "searchParams">) {
  const { retour } = await searchParams;
  if (parseAdminAccess(process.env).mode !== "accounts") redirect("/admin");
  return (
    <SignInForm
      returnTo={safeReturnPath(Array.isArray(retour) ? retour[0] : retour)}
    />
  );
}

export default function Page({ searchParams }: PageProps<"/admin/connexion">) {
  return (
    <div className="fr-container fr-py-6w">
      <div className="fr-grid-row fr-grid-row--center">
        <div className="fr-col-12 fr-col-md-6">
          <h1>Connexion à l’administration</h1>
          <Suspense fallback={null}>
            <Form searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
