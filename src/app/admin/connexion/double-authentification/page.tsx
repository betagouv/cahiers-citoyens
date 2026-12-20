import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  SIGN_IN_PATH,
  parseAdminAccess,
  safeReturnPath,
} from "@/lib/admin/admin-auth";
import { readAdminSession } from "@/lib/admin/admin-session";
import { getAdminAuth } from "@/lib/admin/auth";
import { AdminAuthFrame } from "../../_components/admin-auth-frame";
import { TwoFactorSetup } from "./two-factor-setup";

export const metadata: Metadata = {
  title: "Double authentification - Administration",
  robots: { index: false, follow: false },
};

type Props = PageProps<"/admin/connexion/double-authentification">;

async function Setup({ searchParams }: Pick<Props, "searchParams">) {
  const { retour } = await searchParams;
  const returnTo = safeReturnPath(Array.isArray(retour) ? retour[0] : retour);
  const access = parseAdminAccess(process.env);
  if (access.mode !== "accounts") redirect("/admin");
  const session = await readAdminSession(
    getAdminAuth(access.config),
    await headers(),
  );
  if (session.status === "signed-out") {
    redirect(`${SIGN_IN_PATH}?retour=${encodeURIComponent(returnTo)}`);
  }
  if (session.status === "signed-in") redirect(returnTo);
  return (
    <>
      <p>
        Connecté avec {session.email}. L’administration demande, en plus du mot
        de passe, un code à usage unique tiré d’une application
        d’authentification.
      </p>
      <TwoFactorSetup returnTo={returnTo} />
    </>
  );
}

export default function Page({ searchParams }: Props) {
  return (
    <AdminAuthFrame title="Activer la double authentification" wide>
      <Suspense fallback={null}>
        <Setup searchParams={searchParams} />
      </Suspense>
    </AdminAuthFrame>
  );
}
