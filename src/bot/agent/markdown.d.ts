// Un fichier .md importé est son texte, intégré au build par esbuild et par
// le plugin de `vitest.config.ts`.
declare module "*.md" {
  const text: string;
  export default text;
}
