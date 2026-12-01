# 규칙 체계 점검 후속 — 숨은 결함 정리 (PR 1)

- 상태: 완료 — 2026-12-01 #59로 머지
- 브랜치: `docs/harness-audit-fixes`
- 관련 이슈: 없음
- 작성일: 2026-12-01

## 목표

2026-12-01 규칙 체계 점검에서 나온 high 결함 중 **결정 없이 고칠 수 있는 것**과,
점검 중 사람이 내린 결정 2건이 레포에 반영된다. 고친 결함이 다시 생기면 `check-docs`가 막는다.

## 배경

2026-09-10에 만든 하네스(001)를 3개 관점으로 점검했다: 내부 정합성, 최신 에이전트 도구 대비,
최신 모델 관점의 지시문 품질. 그 결과를 PR 5개로 나눴고 이 계획은 첫 번째다.

결정 2건:
- 리뷰 정책 — approval 0 유지 + 리뷰 봇 필수 체크 + 민감 경로 CODEOWNERS
- Figma는 탐색·시안용, 확정 값만 문서·코드로

## 변경할 파일

| 파일 | 무엇을 |
|---|---|
| `docs/architecture.md` | 주석에 묻힌 결정 4건을 꺼냄. 결정 2건 추가 |
| `apps/api/CLAUDE.md` | 새로 만듦 (`@AGENTS.md`) |
| `scripts/check-docs.mjs` | 주석 속 헤딩 검사, 하위 AGENTS.md ↔ CLAUDE.md 짝 검사, 근거 경로 교체 |
| `scripts/docs-rules.mjs` | 새 검사의 판정 로직 (순수 함수) |
| `scripts/check-docs.test.mjs` | 새 검사의 테스트 |
| `docs/exec-plans/{active→completed}/001-…` | 완료로 닫고 Phase 5 분리 |
| `docs/exec-plans/active/011-…` | 분리한 Phase 5 |

## 하위 작업

- [x] `architecture.md` 117~168줄 HTML 주석 해제
- [x] 리뷰 정책·Figma 결정을 `architecture.md`에 기록
- [x] `apps/api/CLAUDE.md` 추가
- [x] `check-docs`: 주석 안의 마크다운 헤딩을 실패로
- [x] `check-docs`: 하위 `AGENTS.md`가 있으면 `@AGENTS.md`만 담은 `CLAUDE.md`가 있어야 함
- [x] `check-docs` 실패 메시지의 근거 경로를 completed로 교체
- [x] 001을 completed로, Phase 5를 011로 분리
- [x] 테스트 작성
- [x] `pnpm verify` 통과
- [x] 머지 후 completed로 이동

## 결정 로그

- **2026-12-01** — 009를 completed로 옮기는 일은 빠짐. 이유: 점검과 같은 날 #56으로 이미 머지됨.
- **2026-12-01** — `apps/api/CLAUDE.md`를 만듦. 이유: 루트에 `CLAUDE.md`가 있으면 Claude Code는
  하위 `AGENTS.md`를 자동으로 읽지 않는다. `apps/web`에만 포인터가 있어 api 규칙(Prisma 7 등)이
  Claude에만 빠지고 있었다.
- **2026-12-01** — 리뷰 정책과 Figma 결정은 `architecture.md`에 둠. 이유: 계획 문서는 끝나면 옮겨지므로
  오래 유지할 결정의 근거로 쓰면 안 된다. 001이 그렇게 쓰이다가 닫히지 못했다.
  같은 이유로 리뷰 정책 구현 후속은 이 계획이 아니라 `architecture.md` "미해결/보류 사항"에 둠.
- **2026-12-01** — 판정 로직을 `docs-rules.mjs`로 분리함. 이유: `check-docs.mjs`에 "직접 실행될 때만
  main()" 가드를 두고 테스트에서 import했더니, 심볼릭 링크 경로로 실행하면 가드가 어긋나 아무것도
  검사하지 않고 0으로 끝났다(`/code-review` 지적). 진입 스크립트는 무조건 실행되게 둠.

## 검증 방법

- `pnpm verify` green
- `architecture.md` 끝에 `<!--` 로 헤딩을 감싼 뒤 `node scripts/check-docs.mjs` → 수정 지침과 함께 실패
- `apps/api/CLAUDE.md`를 지운 뒤 `node scripts/check-docs.mjs` → 수정 지침과 함께 실패

## 미결 / 후속

점검에서 나온 나머지는 아래 PR로 나눠 진행한다.

- **리뷰 정책 구현** — [architecture.md](../../architecture.md) "미해결/보류 사항" 참고
- **PR 2 진입점 문장** — exec-plan 생략 기준을 규모·위험으로, "막혔을 때"의 범위를 제품·디자인 결정으로 좁히기,
  디자인 토큰 규칙 모순 해소(위 Figma 결정 반영), verify 시점을 실제 훅에 맞추기, "2인 팀" 문구, `git stash` 권장
- **PR 3 기계 검사 승격** ([012](012-enforce-doc-rules.md)) — `permissions.deny`(`.env`·`.logs/`), `no-console`, hex·`dark:` 금지,
  금칙어 시드 테스트, 기존 마이그레이션 수정 차단, secret scanning, commitlint `ignores` 정정, allowlist 확대,
  커밋 설명 명사형 검사(`~다`로 끝나면 거부)
- **PR 4 구조 정리** ([013](013-structure-cleanup.md)) — `requirements.md` §10 축약·분리, 중복 서술 정리, 앱 README 보일러플레이트,
  `docs/references/` 빈 체크리스트 닫기, gardening 노이즈(shadcn `ui/`)
- **PR 5** ([014](014-plan-and-ship-tools.md)) — `pnpm new-plan` 스크립트, `/ship` Skill
