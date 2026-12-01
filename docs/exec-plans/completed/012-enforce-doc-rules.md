# 문서에만 있던 규칙을 기계 검사로 옮김 (PR 3)

- 상태: 완료 — 2026-12-01 #61로 머지
- 브랜치: `chore/enforce-doc-rules`
- 관련 이슈: 없음
- 작성일: 2026-12-01

## 목표

2026-12-01 점검에서 "문서에만 있고 아무것도 막지 않는다"로 분류된 규칙 중 싸게 기계화할 수 있는 것이
`pnpm verify`(로컬 훅·CI)나 Claude Code 설정에서 막힌다. 각 검사의 메시지는 고치는 방법을 함께 알려준다.

## 배경

[010](010-harness-audit-fixes.md)의 후속 "PR 3". 불변 조건은 문서가 아니라 기계로 강제한다는 하네스 원칙
([001](../completed/001-harness-engineering.md) 배경 3번)을 문서 규칙 쪽으로 넓힌다.

## 변경할 파일

| 파일 | 무엇을 |
|---|---|
| `.claude/settings.json` | `.env`·`.logs/` 읽기 deny, `migrate reset` ask, allowlist 확대 |
| `apps/api/eslint.config.mjs` | `no-console` |
| `apps/web/eslint.config.mjs` | hex 색 리터럴·`dark:` 금지 (`components/ui/`는 `dark:`만 예외) |
| `apps/web/app/layout.tsx` | `themeColor`만 예외 주석 |
| `apps/api/prisma/seed-data.ts` | 시드 데이터를 DB 연결 없이 import할 수 있게 분리 |
| `apps/api/src/common/forbidden-expressions.ts` (+spec) | 금칙 표현 목록과 시드 문구 테스트 |
| `commitlint.config.mjs` (+`scripts/commitlint.test.mjs`) | `ignores` 제거, Dependabot은 길이만 예외, 설명 명사형 검사 |
| `scripts/check-migrations.mjs`, `migration-rules.mjs` (+test) | 기존 마이그레이션 수정·삭제 차단 |
| `package.json`, `.github/workflows/ci.yml` | verify에 마이그레이션 검사 편입, CI는 전체 히스토리 체크아웃 |
| 규칙 문서 | 각 규칙 옆에 무엇이 막는지 한 줄 |

## 하위 작업

- [x] Claude Code `permissions.deny` (`.env`·`.logs/`), `ask`, allowlist
- [x] api `no-console`
- [x] web hex·`dark:` lint
- [x] 금칙어 시드 테스트
- [x] commitlint 정정과 명사형 검사
- [x] 기존 마이그레이션 변경 검사 + CI 편입
- [x] 규칙 문서에 강제 수단 표기
- [x] 테스트 작성
- [x] `pnpm verify` 통과
- [x] 머지 후 completed로 이동

## 결정 로그

- **2026-12-01** — deny는 Read 도구만 막는다. Bash `cat .env`는 막지 못하므로 문서에 그렇게 적음.
  `.env.staging` 같은 목록 밖 이름도 막지 못한다. 새 env 파일 이름을 만들면 목록에 추가한다.
- **2026-12-01** — `.env` deny를 `.env.*` 와일드카드가 아니라 파일명 목록으로 둠. 이유: 와일드카드는
  에이전트가 갱신해야 하는 `.env.example`까지 막는다. 실제로 `.env`·`.logs/` 읽기는 거부되고
  `.env.example`은 읽히는 것을 이 세션에서 확인했다.
- **2026-12-01** — commitlint `ignores`를 없애고 Dependabot 예외를 길이 규칙 안으로 옮김. 이유: `ignores`는
  모든 규칙을 건너뛰어서 문서("길이만 예외")와 달랐다. 옮기다 보니 Dependabot 본문의 URL 줄이 100자 본문
  규칙에도 걸린다는 것이 드러나 본문 줄 길이도 같은 방식으로 예외 처리했다.
- **2026-12-01** — `components/ui/`의 `dark:`는 허용함. 이유: shadcn 원본을 원본에 가깝게 두는 규칙과 충돌한다.
  죽은 코드지만 지우면 shadcn 업데이트와 비교하기 어려워진다.
- **2026-12-01** — 마이그레이션 검사를 별도 CI job이 아니라 `pnpm verify` 안에 둠. 이유: 브랜치 보호의 필수 체크는
  `verify`와 `commit message`뿐이라 새 job은 admin이 설정을 바꾸기 전까지 막지 못한다. 로컬 pre-push에서도 돈다.
- **2026-12-01** — hex 검사는 색이 쓰이는 문맥만 봄: 문자열 전체가 색, Tailwind 임의값 `[#…]`, 스타일 값 `: #…`.
  이유: 처음엔 `#` 뒤 hex 3~8자리를 전부 잡아 "리뷰 #123" 같은 번호까지 막았다(`/code-review` 지적).
  알려진 한계: `href="#add"`처럼 문자열 전체가 hex 모양인 앵커는 잡힌다. 생기면 그 줄만 예외 주석을 단다.
- **2026-12-01** — 마이그레이션 검사는 커밋되지 않은 변경도 봄. 이유: 커밋 전에 `pnpm verify`를 돌려도
  통과해서 push 때에야 드러났다(`/code-review` 지적). 이 브랜치에서 새로 만든 마이그레이션은 제외한다.
- **2026-12-01** — 금칙어 목록은 golden-rules §6 표를 옮긴 것으로 한정함. 이유: "개선"처럼 넓은 단어를 넣으면
  권장 표현("여드름성 피부 완화에 도움")까지 막는다. 넓은 판단은 사람 몫으로 남긴다.

## 검증 방법

- `pnpm verify` green
- `apps/api/prisma/migrations/<기존>/migration.sql`을 고쳐 커밋 → `pnpm check:migrations` 실패 (확인함)
- web 컴포넌트에 `className="bg-[#fff] dark:bg-black"` → `pnpm --filter web lint` 실패
- api `src`에 `console.log` → `pnpm --filter api lint` 실패
- 시드 문구에 "피부 재생" → `pnpm --filter api test` 실패
- `docs: 규칙을 정리한다` 커밋 → commitlint 실패

## 미결 / 후속

- **GitHub secret scanning·push protection** — 꺼져 있음(2026-12-01 확인). 레포 설정이라 admin이 켠다.
  public 레포라 비용 없음
- LLM 리뷰 요약 출력 가드 — 그 기능을 만들 때 `findForbiddenExpressions`를 쓴다
- `scripts/gardening.mjs`에도 "직접 실행될 때만 main()" 가드가 남아 있음. 심볼릭 링크 경로에서 조용히
  건너뛴다. 막는 검사가 아니라 위험은 낮지만 같은 방식으로 분리하는 편이 낫다
