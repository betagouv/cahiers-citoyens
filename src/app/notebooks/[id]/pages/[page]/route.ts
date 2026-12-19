import { getPageImage, parsePageImageTarget } from "@/lib/page-image";
import { servePageImage } from "@/lib/serve-page-image";

// La base décide à chaque requête de ce qui est visible. Un cahier retiré,
// une page absente ou une version qui n'est plus en ligne répondent 404.
export async function GET(
  request: Request,
  context: RouteContext<"/notebooks/[id]/pages/[page]">,
) {
  const { id, page } = await context.params;
  const target = parsePageImageTarget(
    page,
    new URL(request.url).searchParams.get("v"),
  );
  const image =
    target === undefined ? undefined : await getPageImage(id, target);
  return servePageImage(image, request.signal);
}
