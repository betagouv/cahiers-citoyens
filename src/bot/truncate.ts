// Coupe un texte à `max` caractères, points de suspension compris.
export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}
