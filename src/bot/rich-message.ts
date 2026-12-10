import { escapeHtml } from "../lib/page-report/page-report";
import type { FormattedText } from "./markdown-message";

// Un morceau de texte, en gras ou non. Il est toujours échappé : un nom de
// fichier ou un message d'erreur venus d'un ZIP s'affichent tels quels.
export type Span = string | { strong: string };

// Un paragraphe, ou une liste à puces dont chaque élément est une ligne.
export type Block = readonly Span[] | { list: readonly (readonly Span[])[] };

function spanText(span: Span): string {
  return typeof span === "string" ? span : span.strong;
}

function spanHtml(span: Span): string {
  return typeof span === "string"
    ? escapeHtml(span)
    : `<strong>${escapeHtml(span.strong)}</strong>`;
}

function lineText(spans: readonly Span[]): string {
  return spans.map(spanText).join("");
}

function lineHtml(spans: readonly Span[]): string {
  return spans.map(spanHtml).join("");
}

function blockText(block: Block): string {
  return "list" in block
    ? block.list.map((item) => `- ${lineText(item)}`).join("\n")
    : lineText(block);
}

function blockHtml(block: Block): string {
  return "list" in block
    ? `<ul>${block.list.map((item) => `<li>${lineHtml(item)}</li>`).join("")}</ul>`
    : `<p>${lineHtml(block)}</p>`;
}

// Un message fixe de l'assistant, mis en page pour Tchap. `body` garde le
// même texte, sans gras, pour les clients sans HTML.
export function richMessage(...blocks: readonly Block[]): FormattedText {
  return {
    body: blocks.map(blockText).join("\n\n"),
    format: "org.matrix.custom.html",
    formatted_body: blocks.map(blockHtml).join(""),
  };
}
