// https://docs.expo.dev/guides/using-eslint/
const path = require("node:path");
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const boundaries = require("eslint-plugin-boundaries");
const jestPlugin = require("eslint-plugin-jest");
const testingLibrary = require("eslint-plugin-testing-library");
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

const paperModalImport = {
  name: "react-native-paper",
  importNames: ["Modal"],
  message: "Use Modal from components/dialog/modal, whose backdrop has a translated name.",
};

const paperButtonImport = {
  name: "react-native-paper",
  importNames: ["Button"],
  message:
    "Use AppButton (components/display/app-button), so every button has the same corners and one of two heights.",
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
                { to: { element: { type: "util", fileInternalPath: "geo/{trail-end,recorded-walk}.ts" } } },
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
        {
          selector:
            "JSXOpeningElement[name.name='Pressable']:not(:has(> JSXAttribute[name.name=/^(accessibilityRole|accessible)$/]))",
          message:
            "Give a Pressable an accessibilityRole, and an accessibilityLabel when it shows only an icon. Use accessible={false} for a backdrop with a close button beside it.",
        },
        {
          // keep-comment: Paper's own labels are hard-coded English, which a screen reader reads aloud
          selector: [
            "JSXOpeningElement[name.name='Menu']:not(:has(> JSXAttribute[name.name='overlayAccessibilityLabel']))",
            "JSXOpeningElement[name.name='Chip']:has(> JSXAttribute[name.name='onClose']):not(:has(> JSXAttribute[name.name='closeIconAccessibilityLabel']))",
            "JSXOpeningElement[name.name='Searchbar']:not(:has(> JSXAttribute[name.name='clearAccessibilityLabel']))",
            "JSXOpeningElement[name.name='Searchbar']:not(:has(> JSXAttribute[name.name='searchAccessibilityLabel']))",
          ].join(", "),
          message:
            "Pass a translated label: overlayAccessibilityLabel (Menu), closeIconAccessibilityLabel (Chip), searchAccessibilityLabel and clearAccessibilityLabel (Searchbar).",
        },
      ],
      "no-restricted-imports": [
        "error",
        { paths: [paperModalImport, paperButtonImport], patterns: [backButtonImport] },
      ],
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
            paperModalImport,
            paperButtonImport,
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
    files: [
      "src/components/layout/screen-header.tsx",
      "src/components/dialog/modal.tsx",
      "src/components/display/app-button.tsx",
    ],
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
    },
  },
  {
    // Test files and the harness: the current practice of Jest and React Native Testing Library, as their plugins define it.
    files: ["**/*.test.ts", "**/*.test.tsx", "**/__tests__/**", "src/test/**"],
    extends: [
      jestPlugin.configs["flat/recommended"],
      jestPlugin.configs["flat/style"],
      testingLibrary.configs["flat/react"],
    ],
    settings: {
      // keep-comment: else the helpers in test/composites.ts, which return no host element, count as screen queries
      "testing-library/custom-queries": "off",
    },
    rules: {
      "jest/expect-expect": ["error", { assertFunctionNames: ["expect", "expect*"] }],
      "jest/no-conditional-in-test": "off",
      "jest/no-duplicate-hooks": "error",
      "jest/prefer-comparison-matcher": "error",
      "jest/prefer-equality-matcher": "error",
      "jest/prefer-hooks-in-order": "error",
      "jest/prefer-hooks-on-top": "error",
      "jest/prefer-jest-mocked": "error",
      "jest/prefer-mock-promise-shorthand": "error",
      "jest/prefer-spy-on": "error",
      "jest/require-to-throw-message": "error",
      "testing-library/prefer-explicit-assert": ["error", { assertion: "toBeOnTheScreen", includeFindQueries: false }],
      // keep-comment: RNTL 14's render and fireEvent are async and must be awaited; the plugin knows only the sync ones
      "testing-library/no-await-sync-events": "off",
      // keep-comment: renderWithProviders also returns the store and the query client, so its result is not a screen
      "testing-library/render-result-naming-convention": "off",
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='fireEvent'][callee.property.name=/^(press|changeText)$/]",
          message: "Use userEvent (user.press, user.type, user.paste): it fires the events a real finger does.",
        },
        {
          selector: "AssignmentExpression[left.object.name='Platform'][left.property.name='OS']",
          message: "Use setPlatform() from @/test/platform: it is restored after the test.",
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
