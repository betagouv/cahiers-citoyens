import { type MarkedToken, type Token, type Tokens, lexer } from "marked";

// Un message Matrix mis en page : `body` pour les clients sans HTML,
// `formatted_body` pour Tchap.
export interface FormattedText {
  body: string;
  format: "org.matrix.custom.html";
  formatted_body: string;
}

interface Rendered {
  html: string;
  text: string;
}

const EMPTY: Rendered = { html: "", text: "" };

// Tous les jetons de marked sans extension. Le type `Token` y ajoute ceux des
// extensions, que ce module n'enregistre pas.
const MARKED_TYPES: Record<MarkedToken["type"], true> = {
  blockquote: true,
  br: true,
  checkbox: true,
  code: true,
  codespan: true,
  def: true,
  del: true,
  em: true,
  escape: true,
  heading: true,
  hr: true,
  html: true,
  image: true,
  link: true,
  list: true,
  list_item: true,
  paragraph: true,
  space: true,
  strong: true,
  table: true,
  text: true,
};

function isMarkedToken(token: Token): token is MarkedToken {
  return Object.hasOwn(MARKED_TYPES, token.type);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Un identifiant Matrix (@nom:serveur), hors adresse e-mail et sans le point
// final d'une phrase.
const MATRIX_USER_ID =
  /(?<![\w@])@[a-z0-9._=\-/+]+:[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?(?::\d+)?/g;

// Tchap affiche un lien matrix.to vers un compte comme une pastille au nom
// du compte. Le message ne notifie personne : `m.mentions` reste vide.
function withPills(html: string): string {
  return html.replace(
    MATRIX_USER_ID,
    (id) => `<a href="https://matrix.to/#/${id}">${id}</a>`,
  );
}

// Seuls les liens web passent : `javascript:`, `data:` ou `mailto:` perdent
// leur lien et gardent leur texte.
function webHref(href: string): string | undefined {
  const url = URL.parse(href);
  return url?.protocol === "http:" || url?.protocol === "https:"
    ? url.href
    : undefined;
}

function join(parts: readonly Rendered[], separator: string): Rendered {
  return {
    html: parts.map(({ html }) => html).join(""),
    text: parts.map(({ text }) => text).join(separator),
  };
}

function wrap(tag: string, { html, text }: Rendered): Rendered {
  return { html: `<${tag}>${html}</${tag}>`, text };
}

// Le texte source, tel quel : HTML brut, tableau, ou tout ce que la
// messagerie n'affiche pas.
function verbatim(raw: string): Rendered {
  const text = raw.trim();
  return { html: escapeHtml(text).replaceAll("\n", "<br>"), text };
}

function plain(text: string, inLink: boolean): Rendered {
  const html = escapeHtml(text);
  return { html: inLink ? html : withPills(html), text };
}

function inline(tokens: readonly Token[], inLink = false): Rendered {
  return join(
    tokens.filter(isMarkedToken).map((token) => inlineToken(token, inLink)),
    "",
  );
}

function linkToken(token: Tokens.Link, inLink: boolean): Rendered {
  const label = inline(token.tokens, true);
  const href = webHref(token.href);
  if (href === undefined || inLink) return label;
  return {
    html: `<a href="${escapeHtml(href)}">${label.html}</a>`,
    text: label.text === token.href ? href : `${label.text} (${href})`,
  };
}

function inlineToken(token: MarkedToken, inLink: boolean): Rendered {
  switch (token.type) {
    // Le texte d'un élément de liste porte ses propres jetons.
    case "text":
      return token.tokens === undefined
        ? plain(token.text, inLink)
        : inline(token.tokens, inLink);
    case "escape":
      return plain(token.text, inLink);
    case "strong":
      return wrap("strong", inline(token.tokens, inLink));
    case "em":
      return wrap("em", inline(token.tokens, inLink));
    case "del":
      return wrap("del", inline(token.tokens, inLink));
    case "codespan":
      return {
        html: `<code>${escapeHtml(token.text)}</code>`,
        text: token.text,
      };
    case "br":
      return { html: "<br>", text: "\n" };
    case "link":
      return linkToken(token, inLink);
    case "image":
      return { html: escapeHtml(token.text), text: token.text };
    // Le HTML s'affiche tel qu'écrit. Les jetons de bloc n'arrivent pas
    // ici ; s'ils arrivaient, leur texte source aussi.
    case "html":
    case "blockquote":
    case "checkbox":
    case "code":
    case "def":
    case "heading":
    case "hr":
    case "list":
    case "list_item":
    case "paragraph":
    case "space":
    case "table":
      return verbatim(token.raw);
  }
}

function blocks(tokens: readonly Token[]): Rendered {
  return join(
    tokens
      .filter(isMarkedToken)
      .map(blockToken)
      .filter(({ text }) => text !== ""),
    "\n\n",
  );
}

function indent(text: string, first: string, rest: string): string {
  return text
    .split("\n")
    .map((line, index) => `${index === 0 ? first : rest}${line}`)
    .join("\n");
}

function listToken({ ordered, start, items }: Tokens.List): Rendered {
  const first = start === "" ? 1 : start;
  const rendered = items.map((item, index) => {
    const { html, text } = blocks(item.tokens);
    const marker = ordered ? `${first + index}. ` : "- ";
    return {
      html: `<li>${html}</li>`,
      text: indent(text, marker, " ".repeat(marker.length)),
    };
  });
  const { html, text } = join(rendered, "\n");
  const tag = ordered ? "ol" : "ul";
  const attributes = ordered && first !== 1 ? ` start="${first}"` : "";
  return { html: `<${tag}${attributes}>${html}</${tag}>`, text };
}

function blockToken(token: MarkedToken): Rendered {
  switch (token.type) {
    case "paragraph":
      return wrap("p", inline(token.tokens));
    case "text":
      return inlineToken(token, false);
    // Pas de titre dans un message : le gras en tient lieu.
    case "heading":
      return wrap("p", wrap("strong", inline(token.tokens)));
    case "list":
      return listToken(token);
    case "blockquote": {
      const { html, text } = blocks(token.tokens);
      return {
        html: `<blockquote>${html}</blockquote>`,
        text: indent(text, "> ", "> "),
      };
    }
    case "code":
      return {
        html: `<pre><code>${escapeHtml(token.text)}</code></pre>`,
        text: token.text,
      };
    case "space":
    case "hr":
    case "def":
    case "checkbox":
      return EMPTY;
    // Le HTML et les tableaux s'affichent tels qu'écrits. Les jetons en
    // ligne n'arrivent pas ici ; s'ils arrivaient, leur texte source aussi.
    case "html":
    case "table":
    case "list_item":
    case "br":
    case "codespan":
    case "del":
    case "em":
    case "escape":
    case "image":
    case "link":
    case "strong":
      return wrap("p", verbatim(token.raw));
  }
}

// Le Markdown du modèle en HTML de Matrix. Le HTML écrit dans le Markdown
// n'est jamais rendu, il s'affiche échappé : le modèle peut recopier du texte
// venu du public. Seules sortent les balises que Matrix accepte : p, strong,
// em, del, ul, ol, li, a (liens http et https), code, pre, br et blockquote.
export function formatMarkdown(markdown: string): FormattedText {
  const { html, text } = blocks(lexer(markdown));
  return { body: text, format: "org.matrix.custom.html", formatted_body: html };
}
