import type { PageImage } from "./page-image";
import { pageImageError, pageImageResponse } from "./page-image-response";
import { StorageNotConfiguredError, openObject } from "./s3-storage";

// L'image transite par ce serveur : le bucket reste privé. `undefined` : la
// base ne connaît pas l'image, ou ne veut pas la montrer.
export async function servePageImage(
  image: PageImage | undefined,
  signal: AbortSignal,
): Promise<Response> {
  if (image === undefined) return pageImageError("Image introuvable", 404);
  let object;
  try {
    object = await openObject(image.key, signal);
  } catch (error) {
    if (error instanceof StorageNotConfiguredError) {
      console.error(`Image ${image.key} indisponible : ${error.message}`);
      return pageImageError("Stockage des images non configuré", 503);
    }
    console.error(`Image ${image.key} illisible dans le stockage`, error);
    return pageImageError("Stockage des images indisponible", 502);
  }
  if (object === undefined) return pageImageError("Image introuvable", 404);
  return pageImageResponse(image.contentType, object);
}
