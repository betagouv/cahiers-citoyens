import { act } from "react";
import { vi } from "vitest";
import { typeInto } from "./dom";

// Le client Better Auth du navigateur, remplacé par des fonctions espionnes.
export const fakeAuthClient = {
  signIn: { email: vi.fn() },
  signOut: vi.fn(),
  useSession: vi.fn<() => { data: unknown }>(() => ({ data: null })),
  twoFactor: {
    enable: vi.fn(),
    verifyTotp: vi.fn(),
    verifyBackupCode: vi.fn(),
  },
};

export function failure(status: number, code?: string) {
  return { data: null, error: { status, code } };
}

export async function fill(
  container: HTMLElement,
  values: Record<string, string>,
) {
  for (const [name, value] of Object.entries(values)) {
    const input = container.querySelector(`input[name="${name}"]`);
    if (!(input instanceof HTMLInputElement)) throw new Error(name);
    await typeInto(input, value);
  }
}

export async function submit(container: HTMLElement) {
  const button = container.querySelector("form button[type=submit]");
  if (!(button instanceof HTMLButtonElement)) throw new Error("pas d'envoi");
  await act(async () => {
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}
