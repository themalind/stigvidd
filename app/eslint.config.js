// https://docs.expo.dev/guides/using-eslint/
const path = require("node:path");
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const boundaries = require("eslint-plugin-boundaries");
const tsRecommended = require("@typescript-eslint/eslint-plugin").configs["flat/recommended"];

// The folders of src/ and who may import whom; docs/conventions/app.md explains each one.
const layers = [
  ["route", "app"],
  ["component", "components"],
  ["hook", "hooks"],
  ["atom", "atoms"],
  ["service", "services"],
  ["api", "api"],
  ["util", "utils"],
  ["data", "data"],
  ["constant", "constants"],
  ["i18n", "i18n"],
  ["asset", "assets"],
  ["types", "@types"],
  ["harness", "test"],
];

const to = (...types) => ({ to: { element: { types } } });

const backButtonImport = {
  group: ["**/back-button"],
  message: "Use ScreenHeader (components/layout/screen-header), so every screen's header looks the same.",
};

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", ".expo/*", "coverage/*"],
  },
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      ...Object.assign({}, ...tsRecommended.map((config) => config.rules)),
      "@typescript-eslint/no-non-null-assertion": "error",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: path.dirname(require.resolve("./tsconfig.json")) },
    },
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
      "@typescript-eslint/no-unnecessary-condition": "error",
      "@typescript-eslint/use-unknown-in-catch-callback-variable": "error",
      "@typescript-eslint/restrict-template-expressions": "error",
      "@typescript-eslint/only-throw-error": "error",
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-console": "error",
    },
  },
  {
    files: ["src/**/*.{ts,tsx,js,jsx}"],
    ignores: ["**/__tests__/**", "**/__mocks__/**", "**/*.test.{ts,tsx}", "src/test/**"],
    plugins: { boundaries },
    settings: {
      "import/resolver": { typescript: { alwaysTryTypes: true } },
      "boundaries/elements": layers.map(([type, folder]) => ({
        type,
        pattern: `src/${folder}`,
        partialMatch: false,
      })),
      "boundaries/legacy-templates": false,
    },
    rules: {
      "boundaries/dependencies": [
        "error",
        {
          default: "disallow",
          message: "{{ from.element.type }} may not import {{ to.element.type }} (docs/conventions/app.md)",
          policies: [
            {
              from: { element: { type: "route" } },
              allow: to("component", "hook", "atom", "service", "api", "util", "data", "constant", "i18n", "asset"),
            },
            {
              from: { element: { type: "component" } },
              allow: to("hook", "atom", "service", "api", "util", "data", "constant", "i18n", "asset"),
            },
            {
              from: { element: { type: "hook" } },
              allow: [
                to("atom", "service", "api", "util", "data", "constant", "i18n"),
                { to: { element: { type: "component", fileInternalPath: "auth/auth-provider.tsx" } } },
              ],
            },
            {
              from: { element: { type: "atom" } },
              allow: [to("service", "api", "data", "constant"), { ...to("component"), dependency: { kind: "type" } }],
            },
            {
              from: { element: { type: "service" } },
              allow: [
                to("atom", "api", "data", "constant", "i18n"),
                { ...to("component"), dependency: { kind: "type" } },
              ],
            },
            {
              from: { element: { type: "api" } },
              allow: to("service", "data", "constant", "i18n"),
            },
            {
              from: { element: { type: "util" } },
              allow: [
                to("service", "data", "constant", "i18n"),
                { to: { element: { type: "api", fileInternalPath: "core/**" } } },
              ],
            },
            {
              from: { element: { type: "types" } },
              allow: to("i18n"),
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: "Call the API through src/api/core/request.ts (send/sendForJson)." },
      ],
      "no-restricted-syntax": [
        "error",
        {
          // keep-comment: the form object keeps one identity, so the compiled child never re-renders on a new error
          selector:
            "VariableDeclarator[init.callee.name='useFormContext'] > ObjectPattern > Property[key.name='formState'], MemberExpression[object.callee.name='useFormContext'][property.name='formState']",
          message:
            "Read form state with useFormState({ control }); formState from useFormContext goes stale under the React Compiler.",
        },
        {
          selector: [
            "Property[key.name='queryKey'] > ArrayExpression",
            "Property[key.name='queryKeys'] ArrayExpression > ArrayExpression",
            "VariableDeclarator[id.name=/queryKey$/i] > ArrayExpression",
            "JSXAttribute[name.name=/QueryKey$/] ArrayExpression",
            "CallExpression[callee.property.name=/^[gs]etQueryData$/] > ArrayExpression:first-child",
          ].join(", "),
          message: "Take the key from queryKeys (constants/query-keys.ts), so every user of it changes together.",
        },
      ],
      "no-restricted-imports": ["error", { patterns: [backButtonImport] }],
    },
  },
  {
    // keep-comment: the files that draw a tab's scrolling screen; forms, sign-in and the event board scroll on their own
    files: [
      "src/app/**/*.tsx",
      "src/components/**/*-screen.tsx",
      "src/components/area/area-list.tsx",
      "src/components/hike/hike-detail-layout.tsx",
      "src/components/user/user-trail-collection.tsx",
    ],
    ignores: [
      "src/app/**/register.tsx",
      "src/app/**/verify-email.tsx",
      "src/components/auth/login-screen.tsx",
      "src/components/event/event-board-screen.tsx",
      "src/components/event/event-form-screen.tsx",
      "src/components/layout/tab-screen.tsx",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [backButtonImport],
          paths: [
            {
              name: "react-native",
              importNames: ["ScrollView", "FlatList", "SectionList"],
              message: "Use TabScreen (components/layout/tab-screen), which scrolls and brings the back-to-top button.",
            },
          ],
        },
      ],
    },
  },
  {
    // keep-comment: the logger is the one place that writes to the console
    files: ["src/services/logger.ts"],
    rules: { "no-console": "off" },
  },
  {
    files: ["src/components/layout/screen-header.tsx"],
    rules: { "no-restricted-imports": "off" },
  },
  {
    // keep-comment: these talk to Keycloak and the telemetry endpoint, not to the Stigvidd API
    files: ["src/api/core/**", "src/services/keycloak-auth.ts", "src/services/telemetry.ts"],
    rules: { "no-restricted-globals": "off" },
  },
  {
    // Manual mocks are modules Jest loads, not test files, so the patterns below do not
    // reach them — but they call jest.fn() all the same.
    files: ["**/__mocks__/**"],
    languageOptions: { globals: { jest: "readonly" } },
  },
  {
    // The setup files run inside the test environment and use its globals.
    files: ["jest.setup.js", "jest.after-env.js"],
    languageOptions: {
      globals: { jest: "readonly", beforeEach: "readonly", afterEach: "readonly", afterAll: "readonly" },
    },
  },
  {
    // Jest loads its transformer in Node, as a CommonJS module.
    files: ["jest.transformer.js"],
    languageOptions: { globals: { __dirname: "readonly" } },
  },
  {
    // Test files: jest.mock() calls are intentionally placed above imports (babel-jest
    // hoists them), and accessing the i18next default instance's methods trips
    // no-named-as-default-member. Both are expected in this codebase's tests.
    files: ["**/*.test.ts", "**/*.test.tsx", "**/__tests__/**"],
    rules: {
      "import/first": "off",
      "import/no-named-as-default-member": "off",
      "no-console": "off",
      "no-restricted-syntax": [
        "error",
        {
          // keep-comment: flushUntil stops waiting without failing, so a test that ends on it asserts nothing
          selector:
            "CallExpression:matches([callee.name=/^(it|test)$/], [callee.object.name=/^(it|test)$/], [callee.callee.object.name=/^(it|test)$/]) > :function > BlockStatement > ExpressionStatement:last-child > AwaitExpression > CallExpression[callee.name=/^flushUntil(Gone)?$/]",
          message:
            "flushUntil never fails, so a test that ends on it asserts nothing. Follow it with an expect() on the same condition.",
        },
      ],
    },
  },
  {
    // keep-comment: expo-router turns every file under src/app/ into a route, tests included
    files: ["src/app/**/__tests__/**", "src/app/**/__mocks__/**", "src/app/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Program",
          message:
            "Every file under src/app/ is a route. Put a route's test in src/__tests__/app/, mirroring its path.",
        },
      ],
    },
  },
]);
