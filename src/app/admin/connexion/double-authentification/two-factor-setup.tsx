"use client";

import QRCode from "qrcode";
import { useState } from "react";
import { Alert } from "@codegouvfr/react-dsfr/Alert";
import { Button } from "@codegouvfr/react-dsfr/Button";
import { Input } from "@codegouvfr/react-dsfr/Input";
import {
  authClient,
  authErrorMessage,
  formText,
  submitWith,
} from "@/lib/admin/auth-client";

interface Enrollment {
  qrCode: string;
  secret: string;
  backupCodes: string[];
}

function Scan({ enrollment }: { enrollment: Enrollment }) {
  return (
    <>
      <h2 className="fr-h4">2. Ajoutez le compte à votre application</h2>
      <p>
        Scannez ce code avec une application d’authentification (FreeOTP, Aegis,
        Authy, l’application de votre gestionnaire de mots de passe…).
      </p>
      {/* Une image en `data:` : rien à optimiser. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={enrollment.qrCode}
        alt="QR code à scanner avec l’application d’authentification"
        width={200}
        height={200}
      />
      <p className="fr-text--sm">
        Sans appareil photo, saisissez cette clé :{" "}
        <code>{enrollment.secret}</code>
      </p>
      <h2 className="fr-h4">3. Gardez vos codes de secours</h2>
      <p>
        Chacun remplace une fois l’application, si vous perdez votre téléphone.
        Rangez-les dans votre gestionnaire de mots de passe : ils ne seront plus
        affichés.
      </p>
      <ul className="fr-text--sm">
        {enrollment.backupCodes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
    </>
  );
}

type FormAction = (form: FormData) => Promise<void>;

function PasswordForm({ action }: { action: FormAction }) {
  return (
    <form onSubmit={submitWith(action)}>
      <h2 className="fr-h4">1. Confirmez votre mot de passe</h2>
      <Input
        label="Mot de passe"
        nativeInputProps={{
          name: "password",
          type: "password",
          autoComplete: "current-password",
          required: true,
        }}
      />
      <Button type="submit">Continuer</Button>
    </form>
  );
}

function CodeForm({ action }: { action: FormAction }) {
  return (
    <form onSubmit={submitWith(action)}>
      <h2 className="fr-h4">4. Saisissez le code affiché</h2>
      <Input
        label="Code à 6 chiffres"
        nativeInputProps={{
          name: "code",
          autoComplete: "one-time-code",
          inputMode: "numeric",
          required: true,
        }}
      />
      <Button type="submit">Activer et accéder à l’administration</Button>
    </form>
  );
}

// Première connexion : le mot de passe confirmé, Better Auth tire un secret
// TOTP ; la double authentification n'est active qu'une fois un premier code
// vérifié.
export function TwoFactorSetup({ returnTo }: { returnTo: string }) {
  const [enrollment, setEnrollment] = useState<Enrollment>();
  const [error, setError] = useState<string>();

  async function enable(form: FormData) {
    const { data, error } = await authClient.twoFactor.enable({
      password: formText(form, "password"),
    });
    if (error) return setError(authErrorMessage(error));
    const secret =
      "totpURI" in data && new URL(data.totpURI).searchParams.get("secret");
    if (!secret) return setError(authErrorMessage({ status: 500 }));
    setError(undefined);
    setEnrollment({
      qrCode: await QRCode.toDataURL(data.totpURI, { width: 200, margin: 1 }),
      secret,
      backupCodes: data.backupCodes,
    });
  }

  async function verify(form: FormData) {
    const { error } = await authClient.twoFactor.verifyTotp({
      code: formText(form, "code"),
    });
    if (error) return setError(authErrorMessage(error));
    // Un rechargement complet : la page suivante repasse par le proxy.
    window.location.assign(returnTo);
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
      {enrollment === undefined ? (
        <PasswordForm action={enable} />
      ) : (
        <>
          <Scan enrollment={enrollment} />
          <CodeForm action={verify} />
        </>
      )}
    </>
  );
}
