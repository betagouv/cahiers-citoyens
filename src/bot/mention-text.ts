import type { RoomMessage } from "./matrix-sync";

// Texte des liens vers l'assistant dans le HTML : le nom affiché que le
// client a aussi écrit dans `body` (« Assistant : combien… »).
function pillNames(html: string, botUserId: string): string[] {
  const targets = [botUserId, encodeURIComponent(botUserId)].map(
    (id) => `matrix.to/#/${id}`,
  );
  return [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)]
    .filter(([, href]) => targets.some((target) => href.endsWith(target)))
    .map(([, , inner]) => inner.replace(/<[^>]*>/g, "").trim())
    .filter((name) => name !== "");
}

// Le texte du message sans la mention de l'assistant ni la ponctuation qui
// la suit.
export function mentionText(
  message: Pick<RoomMessage, "body" | "formattedBody">,
  botUserId: string,
): string {
  const names = [
    ...pillNames(message.formattedBody ?? "", botUserId),
    botUserId,
  ];
  const text = names.reduce(
    (body, name) => body.split(name).join(" "),
    message.body,
  );
  return text
    .replace(/\s+/g, " ")
    .replace(/^[\s@:,]+/, "")
    .trim();
}
