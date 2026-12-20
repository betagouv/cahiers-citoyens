"use client";

import { SIGN_IN_PATH } from "@/lib/admin/admin-auth";
import { authClient } from "@/lib/admin/auth-client";

export function SignOutButton() {
  async function signOut() {
    await authClient.signOut();
    window.location.assign(SIGN_IN_PATH);
  }
  return (
    <button
      type="button"
      className="fr-link fr-text--sm"
      onClick={() => void signOut()}
    >
      Se déconnecter
    </button>
  );
}
