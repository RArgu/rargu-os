// 017 R2: no-restricted-imports checks static imports and re-exports only.
const siteHelpers = ['stack-colours', 'site-identity', 'email-parts', 'check-no-email']
const restrictedSitePath = new RegExp(
  `^(?!\\./src/)(.*/)?(src/|scripts/(?!(${siteHelpers.join('|')})\\.ts$))`, 'i'
)

module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
  plugins: ['@typescript-eslint'],
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended'],
  env: { browser: true, es2022: true, node: true },
  ignorePatterns: ['dist', 'dist-site', 'node_modules', 'public', 'system', 'content', 'design', 'playwright-report', 'test-results'],
  overrides: [
    {
      files: ['site/**'],
      rules: {
        'no-restricted-imports': ['error', {
          patterns: [
            '**/src/**', '!./src/**',
            '**/scripts/**',
            ...siteHelpers.map(name => `!**/scripts/${name}.ts`),
          ],
        }],
        'no-restricted-syntax': ['error', {
          selector: [
            `:matches(ImportExpression, TSImportType)[source.value=${restrictedSitePath}]`,
            `ImportExpression > TemplateLiteral > TemplateElement:first-child[value.cooked=${restrictedSitePath}]`,
          ].join(', '),
          message: '017 R2 restricts imports from src/ and scripts/.',
        }],
      },
    },
  ],
  rules: {
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    'no-empty': ['error', { allowEmptyCatch: true }],
    'no-control-regex': 'off',
  },
}
