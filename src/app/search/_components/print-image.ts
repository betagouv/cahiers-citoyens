function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// Imprime l'image `src` seule, sur une page : un cadre caché qui ne contient
// qu'elle, imprimé une fois l'image chargée, retiré après l'impression. Le
// titre sert d'en-tête aux navigateurs qui l'impriment.
export function printImage(src: string, title: string) {
  const frame = document.createElement("iframe");
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText =
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.srcdoc = `<!doctype html><html lang="fr"><title>${escapeHtml(title)}</title><style>@page{margin:1cm}html,body{height:100%;margin:0}img{display:block;max-width:100%;max-height:100%;margin:auto}</style><img src="${escapeHtml(src)}" alt="">`;
  frame.addEventListener("load", () => {
    const view = frame.contentWindow;
    if (view === null) return;
    view.addEventListener("afterprint", () => frame.remove());
    view.print();
  });
  document.body.append(frame);
}
