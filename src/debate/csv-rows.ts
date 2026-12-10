// Lecteur CSV (RFC 4180) en flux, pour les fichiers de plusieurs centaines de
// Mo de l'export : champs cités ou non, guillemets doublés, virgules et retours
// à la ligne dans un champ cité, fins de ligne CRLF ou LF. Les lignes vides
// sont ignorées.
export async function* csvRows(
  chunks: AsyncIterable<string>,
): AsyncGenerator<string[]> {
  let row: string[] = [];
  let field = "";
  let quoted = false;
  // Guillemet vu dans un champ cité : fin du champ, ou premier d'une paire
  // dont le second est peut-être dans le morceau suivant.
  let pendingQuote = false;

  function takeRow(): string[] | undefined {
    row.push(field);
    field = "";
    const done = row;
    row = [];
    return done.length > 1 || done[0] !== "" ? done : undefined;
  }

  for await (const chunk of chunks) {
    const ready: string[][] = [];
    for (const char of chunk) {
      if (pendingQuote) {
        pendingQuote = false;
        if (char === '"') {
          field += char;
          continue;
        }
        quoted = false;
      }
      if (quoted) {
        if (char === '"') pendingQuote = true;
        else field += char;
      } else if (char === '"') quoted = true;
      else if (char === ",") {
        row.push(field);
        field = "";
      } else if (char === "\n") {
        const done = takeRow();
        if (done) ready.push(done);
      } else if (char !== "\r") field += char;
    }
    yield* ready;
  }
  const last = takeRow();
  if (last) yield last;
}
