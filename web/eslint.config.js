import fs from "node:fs";
import js from "@eslint/js";
import vitest from "@vitest/eslint-plugin";
import globals from "globals";
import jestDom from "eslint-plugin-jest-dom";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import testingLibrary from "eslint-plugin-testing-library";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

// keep-comment: why package.json overrides minimatch: docs/notes/npm-audit-suggests-eslint-9-minimatch-override-instead.md
// keep-comment: shared -> features -> app, and no feature imports another (github.com/alan2207/bulletproof-react, docs/conventions/web.md)
// keep-comment: a later block replaces an earlier one's no-restricted-imports options, so each block lists every pattern it needs
const features = fs
  .readdirSync(new URL("./src/features", import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const noApp = { group: ["@/app", "@/app/*"], message: "Only app/ composes features; import downwards only." };
const noFeatures = { group: ["@/features", "@/features/*"], message: "Shared code must not depend on a feature." };
const otherFeatures = (feature) => ({
  group: ["@/features/*", `!@/features/${feature}`],
  message: "Features do not import each other: move the code to shared, or compose both in app/routes.",
});
const noClient = {
  group: ["@/api/generated/*", "!@/api/generated/model", "@/api/mutator", "@/api/images"],
  message: "Call the API from features/<x>/api/ or src/api/; components use those hooks.",
};

const restrict = (...patterns) => ({ "no-restricted-imports": ["error", { patterns }] });
const tests = ["src/**/*.test.{ts,tsx}"];

export default defineConfig([
  globalIgnores(["dist"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      "react-refresh/only-export-components": "off",
      "@typescript-eslint/no-non-null-assertion": "error",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/api/generated/**"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/switch-exhaustiveness-check": ["error", { considerDefaultExhaustiveForUnions: true }],
      "@typescript-eslint/no-deprecated": "error",
      "@typescript-eslint/prefer-nullish-coalescing": [
        "error",
        { ignorePrimitives: { string: true, boolean: true }, ignoreBooleanCoercion: true },
      ],
      "@typescript-eslint/return-await": ["error", "in-try-catch"],
      "@typescript-eslint/no-unnecessary-type-assertion": "error",
      "@typescript-eslint/use-unknown-in-catch-callback-variable": "error",
      "@typescript-eslint/restrict-template-expressions": "error",
      "@typescript-eslint/only-throw-error": "error",
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-console": "error",
    },
  },
  {
    // keep-comment: the logger is the one place that writes to the console
    files: ["src/lib/telemetry.ts", ...tests],
    rules: { "no-console": "off" },
  },
  {
    files: ["src/{api,lib,testing}/**/*.{ts,tsx}"],
    rules: restrict(noApp, noFeatures),
  },
  {
    files: ["src/{components,config,hooks,utils}/**/*.{ts,tsx}"],
    rules: restrict(noApp, noFeatures, noClient),
  },
  {
    files: ["src/app/**/*.{ts,tsx}"],
    ignores: tests,
    rules: restrict(noClient),
  },
  ...features.flatMap((feature) => [
    {
      files: [`src/features/${feature}/**/*.{ts,tsx}`],
      ignores: tests,
      rules: restrict(noApp, otherFeatures(feature), noClient),
    },
    {
      files: [
        `src/features/${feature}/api/**/*.{ts,tsx}`,
        ...tests.map((t) => t.replace("src/", `src/features/${feature}/`)),
      ],
      rules: restrict(noApp, otherFeatures(feature)),
    },
  ]),
  {
    // Current practice of Vitest and Testing Library, as their plugins define it.
    files: [...tests, "src/testing/**/*.{ts,tsx}"],
    extends: [vitest.configs.recommended, testingLibrary.configs["flat/react"], jestDom.configs["flat/recommended"]],
    rules: {
      "vitest/no-duplicate-hooks": "error",
      "vitest/prefer-comparison-matcher": "error",
      "vitest/prefer-equality-matcher": "error",
      "vitest/prefer-hooks-in-order": "error",
      "vitest/prefer-hooks-on-top": "error",
      "vitest/prefer-mock-promise-shorthand": "error",
      "vitest/prefer-spy-on": "error",
      "vitest/prefer-to-be": "error",
      "vitest/prefer-to-contain": "error",
      "vitest/prefer-to-have-length": "error",
      "vitest/require-to-throw-message": "error",
      "testing-library/prefer-explicit-assert": [
        "error",
        { assertion: "toBeInTheDocument", includeFindQueries: false },
      ],
      "testing-library/prefer-user-event": "error",
      // keep-comment: a card, a list row and a count beside its label have no role of their own to query
      "testing-library/no-node-access": "off",
      // keep-comment: renderWithProviders also returns the query client, so its result is not a view
      "testing-library/render-result-naming-convention": "off",
      "testing-library/prefer-user-event-setup": "error",
    },
  },
]);
