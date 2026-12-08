// Ce que le navigateur offre pour partager un lien : la feuille de partage du
// système (mobile surtout), sinon le presse-papiers.
export interface ShareTarget {
  share?: (data: ShareData) => Promise<void>;
  clipboard?: Pick<Clipboard, "writeText">;
}

export type ShareOutcome = "shared" | "copied" | "failed";

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

// Partage `url` ; une feuille de partage fermée sans choix compte comme un
// partage, pour ne pas copier le lien dans le dos de l'utilisateur.
export async function shareLink(
  target: ShareTarget,
  title: string,
  url: string,
): Promise<ShareOutcome> {
  if (target.share !== undefined) {
    try {
      await target.share({ title, url });
      return "shared";
    } catch (error) {
      if (isAbort(error)) return "shared";
    }
  }
  if (target.clipboard === undefined) return "failed";
  try {
    await target.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}
