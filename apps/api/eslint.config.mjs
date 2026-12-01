// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      "prettier/prettier": ["error", { endOfLine: "auto" }],
      // pino를 거치지 않은 출력은 JSON 구조를 깨서 pnpm logs:*가 읽지 못한다 (apps/api/AGENTS.md "로깅").
      // PinoLogger를 주입해 this.logger.info({ ... }, '메시지') 형태로 쓴다.
      'no-console': 'error',
    },
  },
  {
    // 시드 같은 CLI 스크립트는 Nest 앱 밖에서 돌아 pino 로거가 없다. 터미널 출력이 맞다.
    files: ['prisma/**/*.ts'],
    rules: { 'no-console': 'off' },
  },
);
