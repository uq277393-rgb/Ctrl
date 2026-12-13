import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', '.ctrl-data/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
