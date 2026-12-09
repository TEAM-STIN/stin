# Windows 개발 환경 공식 지원

- 상태: 진행 중
- 브랜치: `fix/windows-path-tests`
- 관련 이슈: 없음 (PR #72)
- 작성일: 2026-12-01

## 목표

팀원 한 명이 Windows에서 작업한다. Windows(Git for Windows + PowerShell, 에이전트는 Codex)에서
`pnpm install` → `pnpm verify` → `$stin-ship`(2026-12-09 이전 `$ship`)으로 PR 생성까지 macOS와 같은 절차로 끝난다.
CI의 Windows job이 이를 매 PR마다 확인하고, 필수 체크로 걸려 있다.

## 배경

결정과 이유는 [architecture.md](../../architecture.md) "왜 Windows를 지원 환경으로 두는가".
지금까지 레포는 macOS만 전제했다([014](../completed/014-plan-and-ship-tools.md) 미결: "팀원 환경이 macOS라 지금은 문제없음").
2026-12-01 Codex 팀원 확인에서 Windows 환경이 드러났고, 아래가 실패했다.

- API 로그 경로 테스트: 기대값 `/tmp/custom.jsonl` ≠ 실제 `C:\tmp\custom.jsonl`
- web 테스트: `Timeout waiting for worker to respond` (원인 미확인)
- `gh` 미설치로 `$ship`(현 `$stin-ship`)의 PR 생성 단계 불가

## 변경할 파일

| 파일 | 무엇을 |
|---|---|
| `apps/api/src/logger/log-destination.spec.ts` | 경로 기대값을 `path` 모듈로 생성 |
| `.gitattributes` | 저장소 텍스트 파일을 LF로 고정 |
| `pnpm-workspace.yaml` | `shellEmulator: true` — package.json 스크립트를 OS와 무관하게 sh 문법으로 실행 |
| `.github/workflows/ci.yml` | Windows job 추가 |
| `docs/architecture.md` | 결정의 "왜" |
| `docs/workflow.md` | Windows에서 다른 점 |
| `README.md` | 준비물에 `gh` |

## 하위 작업

- [x] `log-destination.spec.ts` 경로 비교를 OS 중립으로
- [x] README 준비물에 `gh` 추가
- [x] `.gitattributes`로 LF 고정
- [x] `shellEmulator: true` — `apps/web`의 `next dev --port ${WEB_PORT:-3000}`이 cmd에서 깨지는 문제
- [x] CI Windows job 추가 (lint·typecheck·test·scripts 테스트)
- [x] architecture.md·workflow.md 기록
- [x] CI Windows job 결과 확인 — web 테스트는 통과(타임아웃 재현 안 됨). `commitlint.test.mjs` 8건 실패 → 수정
- [x] web 워커 타임아웃 진단 — 가용 RAM ~622MB에서 다른 테스트와 겹칠 때만 재현, 단독 실행은 통과. 코드 수정 없음 (아래 결정 로그)
- [x] 팀원 Windows에서 `pnpm verify` 통과 확인 (137초) · `$ship` 일반 문장에서 자동 실행 안 함 확인
- [ ] 브랜치 보호 필수 체크에 Windows job 추가 — 사람(admin)
- [x] `pnpm verify` 통과 (macOS) · CI ubuntu·windows green
- [ ] 머지 후 completed로 이동

## 결정 로그

- **2026-12-01** — Windows를 지원 환경으로 둠. 이유: 팀원 한 명이 Windows에서 작업한다. → architecture.md로 승격함.
- **2026-12-01** — Windows CI는 `build`·문서·마이그레이션 검사를 빼고 lint·typecheck·test만 돈다. 이유: OS 차이가
  드러나는 곳은 경로·셸·프로세스를 쓰는 테스트다. 빌드 산출물과 문서 검사는 OS와 무관하고 ubuntu job이 이미 본다.
- **2026-12-01** — 스크립트 크로스 플랫폼화는 `cross-env` 같은 의존성이 아니라 pnpm 내장 `shellEmulator`로 함.
  이유: 설정 한 줄이고 기존 스크립트(`${WEB_PORT:-3000}`)를 고치지 않아도 된다. macOS에서 기본값·덮어쓰기 둘 다 확인.
- **2026-12-01** — `scripts/worktree-up.sh`는 PowerShell로 옮기지 않고 Git Bash에서 돌리게 함. 이유: Git for Windows에
  bash가 들어 있고 husky 훅도 이미 그걸로 돈다(팀원 확인). 두 벌을 유지할 이유가 없다.
- **2026-12-01** — `commitlint.test.mjs`는 `node_modules/.bin/commitlint` 대신 `@commitlint/cli/cli.js`를 `node`로 실행.
  이유: Windows의 `.bin`은 `.cmd` 래퍼라 `spawnSync`가 바로 실행하지 못한다(Windows CI에서 8건 실패로 발견).
- **2026-12-01** — web 워커 타임아웃은 Vitest 설정을 바꾸지 않음. 이유: windows-latest CI와 팀원 PC 단독 실행에서 모두 통과하고,
  재현은 가용 RAM이 ~622MB일 때 다른 테스트와 겹친 한 번뿐이다. 팀원 PC 측정에서 `--pool=threads`(19초)가 기본 forks(33초)보다
  빨랐으니, 다시 재현되면 `pool: 'threads'`를 먼저 시도한다.

## 검증 방법

- `pnpm verify` green (macOS, push 훅)
- PR의 CI에서 `verify (windows)` job 결과 확인
- 팀원이 Windows + Codex에서 `pnpm verify`, `$stin-ship` 실행

## 미결 / 후속

- web 워커 타임아웃 원인 — [tech-debt-tracker](../tech-debt-tracker.md)
- PR #73(Expo 전환)이 머지되면: iOS 시뮬레이터는 macOS 전용이다. Windows 팀원은 Android 에뮬레이터나 실기기(Expo Go)로
  확인한다. 그 계획에 Windows 기준 실행 방법을 함께 적는다
- `.claude/skills/` 심볼릭 링크: Windows에서 Claude Code를 쓰게 되면 `core.symlinks true`와 개발자 모드가 필요하다.
  Codex는 실제 폴더(`.agents/skills/`)를 읽어서 영향이 없다
