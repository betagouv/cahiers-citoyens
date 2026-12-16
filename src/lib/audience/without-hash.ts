// Deux adresses qui ne diffèrent que par l'ancre montrent la même page.
export function withoutHash(url: string): string {
  return url.split("#", 1)[0];
}
