import { getDatabase } from "@/db/client";
import { getAdminPageImage } from "@/lib/admin/admin-page-image";
import { servePageImage } from "@/lib/serve-page-image";

// L'image d'une page signalée, même masquée. Jamais gardée en cache : la
// page peut changer à la prochaine version du cahier.
export async function GET(
  request: Request,
  context: RouteContext<"/admin/pages/[id]/[page]">,
) {
  const { id, page } = await context.params;
  const response = await servePageImage(
    await getAdminPageImage(getDatabase(), id, page),
    request.signal,
  );
  response.headers.set("Cache-Control", "no-store");
  return response;
}
