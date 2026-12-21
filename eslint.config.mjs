import globals from 'globals';

const baseRules = {
  indent: ['error', 2],
  quotes: ['error', 'single'],
  'linebreak-style': ['error', 'unix'],
  semi: ['error', 'always']
};

export default [
  {
    files: ['public/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser
      }
    },
    rules: baseRules
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.node
      }
    },
    rules: baseRules
  }
];