import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// golden-rules 3번·apps/web/AGENTS.md "화면 규칙"을 기계가 검사하는 형태로 옮긴 것이다.
// 메시지에는 고치는 방법을 함께 적는다 — 에이전트가 메시지만 읽고 다음 행동을 알 수 있어야 한다.
// 색이 쓰이는 문맥만 잡는다: 문자열 전체가 색("#fff"), Tailwind 임의값("bg-[#fff]"), 스타일 값(": #fff").
// "리뷰 #123" 같은 번호나 "#add" 앵커를 색으로 오인하지 않기 위해서다.
const HEX =
  "^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$|\\[#[0-9a-fA-F]{3,8}\\]|:\\s*#[0-9a-fA-F]{3,8}\\b";
const DARK = "(^|\\s)dark:";
const hexMessage =
  "색을 hex로 하드코딩하지 않는다. app/globals.css 토큰(bg-primary, text-foreground 등)을 쓴다. " +
  "토큰에 없는 색이면 사람이 값을 확정한 뒤 토큰과 docs/design-system.md에 먼저 추가한다 (golden-rules 3번).";
const darkMessage =
  "다크모드는 지원하지 않는다. .dark 클래스를 붙이지 않으므로 `dark:` 유틸은 동작하지 않는다. " +
  "지운다 (apps/web/AGENTS.md, architecture.md \"왜 다크모드를 지원하지 않는가\").";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: `Literal[value=/${HEX}/]`, message: hexMessage },
        { selector: `TemplateElement[value.raw=/${HEX}/]`, message: hexMessage },
        { selector: `Literal[value=/${DARK}/]`, message: darkMessage },
        { selector: `TemplateElement[value.raw=/${DARK}/]`, message: darkMessage },
      ],
      // 시그니처를 맞추려고 받았지만 쓰지 않는 인자는 _ 접두사로 표시한다.
      // (예: fetch mock이 fetch와 같은 형태여야 mock.calls 타입이 살아난다)
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  // shadcn 생성물은 원본에 가깝게 유지한다 (apps/web/AGENTS.md "컴포넌트 배치").
  // 원본의 dark: 유틸은 죽은 코드지만 지우면 shadcn 업데이트와 비교하기 어려워진다. hex 검사는 그대로 둔다.
  {
    files: ["components/ui/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: `Literal[value=/${HEX}/]`, message: hexMessage },
        { selector: `TemplateElement[value.raw=/${HEX}/]`, message: hexMessage },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
