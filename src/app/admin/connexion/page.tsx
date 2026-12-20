import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { parseAdminAccess, safeReturnPath } from "@/lib/admin/admin-auth";
import { AdminAuthFrame } from "../_components/admin-auth-frame";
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
    <AdminAuthFrame title="Connexion à l’administration">
      <Suspense fallback={null}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AdminAuthFrame>
  );
}
