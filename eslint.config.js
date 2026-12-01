import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

// ADR-0001: nothing under src/game/ may import React or the UI layer.
const reactBoundary = {
  paths: ['react', 'react-dom'],
  patterns: [
    { group: ['react/*', 'react-dom/*'], message: 'ADR-0001: src/game/ must not depend on React.' },
  ],
};
const simulationBoundary = {
  paths: reactBoundary.paths,
  patterns: [
    ...reactBoundary.patterns,
    { group: ['**/ui', '**/ui/**', 'ui', 'ui/**'], message: 'ADR-0001: src/game/ must not import from src/ui/.' },
  ],
};
// The same boundary for the forms `no-restricted-imports` does not see:
// dynamic `import()` and inline `import('...')` types. `/` is "/".
const reactSource = '^(react|react-dom)(\\u002F|$)';
const uiSource = '(^|\\u002F)ui(\\u002F|$)';
const dynamicBoundary = (source) => [
  { selector: `ImportExpression[source.value=/${source}/i]`, message: 'ADR-0001: src/game/ must not import React or src/ui/, dynamically either.' },
  { selector: `TSImportType Literal[value=/${source}/i]`, message: 'ADR-0001: src/game/ must not reference React or src/ui/ types.' },
];

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/'] },
  // Suppression comments are not honoured: fix the code or change this file.
  { linterOptions: { noInlineConfig: true } },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    // The two classic hook rules only. The plugin's recommended set also
    // carries the React Compiler purity rules (refs, immutability,
    // set-state-in-effect); the shell writes refs during render by design
    // today; adopting those rules is listed in docs/roadmap.md (Engineering).
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/game/**'],
    rules: {
      'no-restricted-imports': ['error', simulationBoundary],
      'no-restricted-syntax': ['error', ...dynamicBoundary(`${reactSource}|${uiSource}`)],
    },
  },
  {
    // Documented exception to ADR-0001: this one test may import the UI's
    // model-scale function. React stays forbidden here too.
    files: ['src/game/modelScale.test.ts'],
    rules: {
      'no-restricted-imports': ['error', reactBoundary],
      'no-restricted-syntax': ['error', ...dynamicBoundary(reactSource)],
    },
  },
);
