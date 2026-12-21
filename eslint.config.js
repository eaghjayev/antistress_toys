// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'public/*'],
  },
  {
    // The toys run their own frame loop: physics state lives in refs and is mutated every
    // frame, outside React. These React Compiler purity rules assume the opposite pattern,
    // and the compiler is not enabled for this app, so they are switched off here.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'react-hooks/refs': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/set-state-in-effect': 'off',
    },
  },
]);
