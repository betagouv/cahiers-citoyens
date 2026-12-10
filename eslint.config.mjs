import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import tseslint from "typescript-eslint";

const NEXT_DEFAULT_EXPORT_FILES = [
  "src/**/{page,layout,template,default,loading,error,global-error,not-found,forbidden,unauthorized}.tsx",
  "src/**/{opengraph-image,twitter-image,icon,apple-icon,sitemap,robots,manifest}.{ts,tsx}",
  // Un .md importé n'a qu'un export, son texte (`src/bot/agent/markdown.d.ts`).
  "src/**/markdown.d.ts",
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "dist/**",
    "coverage/**",
    "next-env.d.ts",
    "data/**",
    ".claude/worktrees/**",
  ]),
  {
    files: ["src/**/*.{ts,tsx}", "scripts/**/*.ts"],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "func-style": ["error", "declaration"],
      "import/no-default-export": "error",
      "import/no-restricted-paths": [
        "error",
        {
          zones: [
            {
              target: [
                "./src/app",
                "./src/db",
                "./src/dsfr-bootstrap",
                "./src/geography",
                "./src/ingestion",
                "./src/lib",
                "./src/proxy.ts",
                "./src/test",
                "./scripts",
              ],
              from: "./src/bot",
              message:
                "Le site ne dépend pas du worker de l'assistant : placer le code partagé sous `src/lib` (le stockage de l'API de l'assistant vit dans `src/lib/bot-api`).",
            },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "TSEnumDeclaration",
          message:
            "Utiliser un objet constant `as const` à la place d'un enum.",
        },
      ],
      "@typescript-eslint/consistent-type-definitions": ["error", "interface"],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ],
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-return": "error",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}", "scripts/**/*.ts"],
    rules: {
      "max-lines": [
        "error",
        { max: 300, skipBlankLines: true, skipComments: true },
      ],
      "max-lines-per-function": [
        "error",
        { max: 60, skipBlankLines: true, skipComments: true },
      ],
    },
  },
  {
    // Dans un salon chiffré, rien ne doit partir en clair : le worker écrit
    // dans les salons par `roomWrites` seulement, que `bot-job.ts` branche.
    files: ["src/bot/**/*.ts"],
    ignores: ["src/bot/bot-job.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "**/lib/tchap",
                "**/lib/tchap-account",
                "@/lib/tchap",
                "@/lib/tchap-account",
              ],
              importNames: ["putRoomEvent", "sendTchapMessage", "reactTo"],
              message:
                "L'assistant écrit dans un salon par `deps.send` ou `deps.react` (`src/bot/room-writes.ts`), qui chiffrent dans un salon chiffré.",
            },
          ],
        },
      ],
    },
  },
  {
    // Un `describe` regroupe des cas indépendants : sa longueur ne mesure pas
    // la complexité d'une fonction.
    files: ["**/*.test.{ts,tsx}"],
    rules: { "max-lines-per-function": "off" },
  },
  {
    files: NEXT_DEFAULT_EXPORT_FILES,
    rules: {
      "import/no-default-export": "off",
    },
  },
]);

export default eslintConfig;
