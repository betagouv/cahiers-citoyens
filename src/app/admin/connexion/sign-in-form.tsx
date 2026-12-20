"use client";

import { useState } from "react";
import { Alert } from "@codegouvfr/react-dsfr/Alert";
import { Button } from "@codegouvfr/react-dsfr/Button";
import { Input } from "@codegouvfr/react-dsfr/Input";
import { TWO_FACTOR_PATH } from "@/lib/admin/admin-auth";
import {
  authClient,
  authErrorMessage,
  formText,
  submitWith,
} from "@/lib/admin/auth-client";

// Un rechargement complet, pas une navigation du routeur : la page suivante
// doit repasser par le proxy avec les nouveaux cookies.
function goTo(path: string) {
  window.location.assign(path);
}

function PasswordStep({
  action,
}: {
  action: (form: FormData) => Promise<void>;
}) {
  return (
    <form onSubmit={submitWith(action)}>
      <Input
        label="Adresse électronique"
        nativeInputProps={{
          name: "email",
          type: "email",
          autoComplete: "username",
          required: true,
        }}
      />
      <Input
        label="Mot de passe"
        nativeInputProps={{
          name: "password",
          type: "password",
          autoComplete: "current-password",
          required: true,
        }}
      />
      <Button type="submit">Se connecter</Button>
    </form>
  );
}

function CodeStep({
  backup,
  onToggle,
  action,
}: {
  backup: boolean;
  onToggle: () => void;
  action: (form: FormData) => Promise<void>;
}) {
  return (
    <form onSubmit={submitWith(action)}>
      <Input
        label={backup ? "Code de secours" : "Code à 6 chiffres"}
        hintText={
          backup
            ? "Un des codes notés à l’activation. Chacun ne sert qu’une fois."
            : "Affiché par votre application d’authentification."
        }
        nativeInputProps={{
          name: "code",
          autoComplete: "one-time-code",
          inputMode: backup ? "text" : "numeric",
          required: true,
        }}
      />
      <ul className="fr-btns-group fr-btns-group--inline">
        <li>
          <Button type="submit">Valider</Button>
        </li>
        <li>
          <Button type="button" priority="tertiary" onClick={onToggle}>
            {backup
              ? "Utiliser l’application d’authentification"
              : "Utiliser un code de secours"}
          </Button>
        </li>
      </ul>
    </form>
  );
}

// Adresse et mot de passe, puis le code de l'application d'authentification
// (ou un code de secours). Un compte sans double authentification part
// l'activer.
export function SignInForm({ returnTo }: { returnTo: string }) {
  const [step, setStep] = useState<"password" | "code">("password");
  const [backup, setBackup] = useState(false);
  const [error, setError] = useState<string>();

  async function signIn(form: FormData) {
    const { data, error } = await authClient.signIn.email({
      email: formText(form, "email"),
      password: formText(form, "password"),
    });
    if (error) return setError(authErrorMessage(error));
    setError(undefined);
    if ("twoFactorRedirect" in data && data.twoFactorRedirect) {
      return setStep("code");
    }
    goTo(`${TWO_FACTOR_PATH}?retour=${encodeURIComponent(returnTo)}`);
  }

  async function verify(form: FormData) {
    const code = formText(form, "code");
    const { error } = backup
      ? await authClient.twoFactor.verifyBackupCode({ code })
      : await authClient.twoFactor.verifyTotp({ code });
    if (error) return setError(authErrorMessage(error));
    goTo(returnTo);
  }

  return (
    <>
      {error && (
        <Alert
          severity="error"
          small
          description={error}
          className="fr-mb-3w"
          role="alert"
        />
      )}
      {step === "password" ? (
        <PasswordStep action={signIn} />
      ) : (
        <CodeStep
          backup={backup}
          onToggle={() => setBackup(!backup)}
          action={verify}
        />
      )}
    </>
  );
}
