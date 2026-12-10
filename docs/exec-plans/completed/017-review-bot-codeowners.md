# 리뷰 봇 필수 체크와 CODEOWNERS 도입

- 상태: 완료 — 2026-12-01 #75(CODEOWNERS)·#78(리뷰 봇)으로 머지
- 브랜치: `docs/review-policy-plan` (계획), 구현은 `chore/codeowners`(#75)·`chore/review-bot`
- 관련 이슈: 없음
- 작성일: 2026-12-01

## 목표

[architecture.md](../../architecture.md) "왜 사람 리뷰 승인을 강제하지 않고 리뷰 봇 체크와 코드 오너로 막는가"를
실제 설정으로 만든다. 아래가 모두 참이면 끝난다.

- 모든 PR에 리뷰 봇 체크 `review-bot`이 붙고, main 브랜치 보호의 필수 체크로 걸려 있다
- 봇이 차단 판정을 내린 PR은 승인으로도 머지할 수 없다
- 봇이 리뷰하지 못한 PR(아래 "리뷰 불가")은 머지가 막히고, 작성자가 아닌 팀원이 승인하면 풀린다
- 민감한 경로는 `.github/CODEOWNERS`로 코드 오너 승인이 필요하다
- 결정이 architecture.md "왜" 항목으로 옮겨지고, "미해결/보류"의 리뷰 정책 항목이 지워진다

## 배경

2026-12-01에 사람 승인 필수(0명)는 유지하고, 봇 판정을 필수 체크로, 민감 경로만 CODEOWNERS로 막기로 정했다.
봇 종류·실패 기준·경로·브랜치 보호는 미정으로 남겼고, 같은 날 사용자와 아래 "결정 로그"대로 정했다.

현재 상태(2026-12-01 확인): Organization free 플랜, public 레포, 팀원 3명 모두 admin, `enforce_admins` 켜짐,
필수 체크는 `verify`·`commit message`, 필수 승인 0, CODEOWNERS 없음. 팀에 Claude Team/Enterprise 플랜이 없어
Claude Approvals는 쓸 수 없다.

## 설계

### 판정 상태

| 상태 | 조건 | 체크 | 푸는 방법 |
|---|---|---|---|
| 통과 | 봇 리뷰 완료, 차단 지적 없음 | 성공 | — |
| 통과(재사용) | PR diff 지문이 마지막으로 통과한 리뷰와 같음 (결정 로그 "diff 지문") | 성공 | — |
| 차단 | 봇 리뷰 완료, 차단 지적 있음 | 실패 | 코드 수정 후 push, 또는 재실행. **승인으로 풀리지 않음** |
| 리뷰 불가 | 한도 초과·토큰 오류·API 장애·timeout·`--max-turns` 초과, Dependabot PR, fork PR, 변경 1,200줄 초과 | 실패 | 작성자가 아닌 팀원(write 권한)의 Approve |
| 대기 | Draft PR | 실행 안 함 | Ready for review로 바꾸면 리뷰 |

- 리뷰 불가를 팀원 승인으로 풀면 체크 설명과 PR 코멘트에 "사람 리뷰로 대체됨"과 사유를 남긴다
- 1,200줄 초과는 코멘트로 "PR을 나눠 주세요"를 먼저 안내한다. 나눌 수 없으면 작성자가 PR 본문에 이유를 적고,
  승인하는 팀원이 그 이유를 보고 판단한다

### 리뷰 실행

| 항목 | 값 |
|---|---|
| 실행 도구 | `anthropics/claude-code-action@v1` |
| 인증 | 레포 secret `CLAUDE_CODE_OAUTH_TOKEN` (`kkyom` 계정, `claude setup-token`으로 발급) |
| 모델 | `.md`만 바뀐 PR은 `--model sonnet --effort medium`, 그 밖은 `--model opus --effort medium`. `--fallback-model`은 쓰지 않음. 2026-12-10부터 Sonnet은 effort high, 구독은 Max — architecture.md 리뷰 봇 항목 |
| 판정 형식 | `--json-schema`로 `{ blocking: boolean, findings: [...] }`를 받아 `structured_output`으로 판정 |
| 상한 | job timeout 20분, `--max-turns 30` |
| 트리거 | `pull_request` (opened·synchronize·reopened·ready_for_review), `pull_request_review` (submitted) |
| 중복 실행 | `concurrency: cancel-in-progress` (PR 번호 기준) |

**차단 기준 (좁게 시작)** — 이 넷만 `blocking: true`. 나머지 지적은 코멘트로만 남긴다.

1. 비밀값(토큰·키·비밀번호·연결 문자열) 노출
2. 데이터 손실 위험이 있는 마이그레이션 (컬럼·테이블 삭제, 기본값 없는 `NOT NULL` 추가 등)
3. 인증·권한 검사 우회
4. architecture.md에 기록된 결정과 정면으로 충돌

**변경 줄 수 계산** — 추가+삭제 줄. 제외: `pnpm-lock.yaml`, `*.snap`, `docs/generated/**`, `migration_lock.toml`.

### CODEOWNERS

경로마다 3명 전원을 코드 오너로 둔다. 효과는 "작성자 말고 팀원 한 명의 승인". 주 담당은 파일 주석과
[team.md](../../team.md)에 적어 리뷰 요청 대상을 알린다.

| 경로 | 주 담당 |
|---|---|
| `apps/api/prisma/migrations/` | `munyeommusang` |
| `.github/`, `.husky/`, `scripts/check-docs.mjs` | `munyeommusang` |
| `AGENTS.md` | `kkyom` |

계정과 역할: `kkyom` 기획·비즈니스·프론트, `UnitarySua0827` AI, `munyeommusang` 백엔드·프론트 보조.

## 변경할 파일

| 파일 | 무엇을 |
|---|---|
| `.github/CODEOWNERS` | 위 경로와 담당. PR B에서 `scripts/review-gate*` 추가 |
| `.github/workflows/review-bot.yml` | 트리거, 건너뛰기·상한 판정, action 실행, 체크 기록 |
| `.github/review-bot/prompt.md`, `schema.json` | 리뷰 지침(차단 기준)과 판정 JSON 스키마 |
| `scripts/review-gate.mjs`, `review-gate-rules.mjs` (+test) | 판정 상태 계산을 순수 함수로: patch-id 비교, 줄 수, `.md` 전용 여부, Dependabot·fork·Draft, 승인 해제 조건 |
| `docs/architecture.md` | 결정 "왜" 항목 추가, "미해결/보류"의 리뷰 정책 항목 삭제 |
| `docs/team.md` | GitHub 계정과 경로별 주 담당 |
| `docs/workflow.md` | 리뷰 불가일 때 푸는 절차, 봇이 고장 났을 때의 비상 절차 |
| GitHub 설정 (admin, 레포 밖) | secret 등록, 브랜치 보호에 코드 오너 리뷰와 `review-bot` 필수 체크 추가 |

## 하위 작업

PR은 둘로 나눈다. CODEOWNERS는 봇과 독립이라 먼저 머지할 수 있다.

**PR A — CODEOWNERS**
- [x] `.github/CODEOWNERS`, `docs/team.md` — #75
- [x] 브랜치 보호에서 코드 오너 리뷰 필수 켜기 (필수 승인 수는 0 유지) — 2026-12-01
- [x] 테스트 PR로 확인: 필수 승인 0 + 코드 오너 리뷰 필수에서 실제로 막히는지, 작성자 외 1명 승인으로 풀리는지
      — #77에서 차단·해제 확인 (2026-12-01)

**PR B — 리뷰 봇**
- [x] `review-gate` 순수 함수와 테스트 (상태 표의 모든 행)
- [x] workflow, 프롬프트, 스키마
- [x] `scripts/review-gate*`를 CODEOWNERS·team.md에 추가
- [x] `/code-review` 지적 반영 (diff 지문, 재실행 조건, 비밀값 유출 방지, 한글 경로, 승인자 조회 예외)
- [x] `kkyom`이 토큰을 발급해 secret 등록 — 2026-12-01
- [x] **관찰 단계** — #78 자체 실행 6회(모두 통과, 1~2분)와 테스트 PR #79~#82로 확인. 결과는 아래 "검증 방법"
- [x] 브랜치 보호에 `review-bot` 필수 체크 추가 — 2026-12-01, GitHub Actions 앱(15368)에 고정
- [x] architecture.md·workflow.md 갱신
- [x] `pnpm verify` 통과
- [x] `/code-review` 통과 — 지적 6건 중 5건 반영, 중복 코멘트 경합은 영향이 작아 보류

**운영**
- [x] 2026-12-08 1주 한도 점검, 2026-12-15 2주 점검 → [architecture.md](../../architecture.md) "미해결/보류 사항"으로 이관

## 결정 로그

- **2026-12-01** — 리뷰 봇은 `claude-code-action` + 개인 구독 OAuth 토큰. 이유: 팀에 Claude Team 플랜이 없어
  Claude Approvals를 못 쓰고, API 키 별도 결제를 피하려고. 공식 문서(`docs/setup.md`)가 Pro/Max의
  `claude setup-token` 토큰을 지원한다. CodeRabbit은 public 레포 무료지만 차단 기능이 유료 플랜이다. → architecture 승격
- **2026-12-01** — 리뷰 불가면 막는다(fail-closed). 출구는 작성자가 아닌 팀원 승인 하나. 이유: 봇 리뷰 없이 넘어가는
  일을 없애되, 주간 한도·토큰 만료로 팀 전체가 며칠씩 멈추는 것은 막으려고. 라벨 같은 출구는 작성자가 직접 붙일 수
  있어 쓰지 않는다. → architecture 승격
- **2026-12-01** — 봇의 차단 판정은 승인으로 풀리지 않는다. 이유: 승인으로 풀리면 필수 체크가 코멘트와 다르지 않다.
- **2026-12-01** — 모델은 Opus effort medium 한 번. 2단계(Sonnet 1차 + Opus 확인)는 쓰지 않는다. `.md`만 바뀐 PR은
  Sonnet medium. 이유: 사용자 결정. 문서 PR은 한도를 아끼려고.
- **2026-12-01** — diff `patch-id`가 같으면 재리뷰를 건너뛴다. main 쪽 변경과의 충돌은 `verify`가 잡는다고 본다.
  이유: strict 브랜치 보호라 main 반영 커밋마다 재리뷰가 돌면 한도를 크게 쓴다.
- **2026-12-01** — Dependabot PR은 리뷰 불가로 막고 팀원 승인으로 푼다. 이유: secret을 읽지 못하고, 의존성 변경은
  공급망 위험이 있어 자동 통과시키지 않는다.
- **2026-12-01** — 변경 1,200줄(자동 생성 파일 제외) 상한. 넘으면 나누기를 안내하고, 나눌 수 없으면 이유를 적고
  팀원 승인. 이유: 지난 코드 PR 30개 중 1개(#61, 1,726줄)만 걸리고 정상 기능 PR(최대 1,198줄)은 통과한다.
  나눌 수 없는 PR(시드 대량 추가, 기계적 리팩터링, 메이저 업그레이드)이 영영 막히지 않게 승인 출구를 둔다.
- **2026-12-01** — 토큰 계정 `kkyom`의 구독은 Pro. 이유: Pro는 Opus 한도가 작아 한도 점검을 1주(2026-12-08)로 앞당긴다.
- **2026-12-01** — Draft PR은 리뷰하지 않는다. timeout 20분, `--max-turns 30`. 이유: 실측 전이라 넉넉하게 잡고
  2주 점검에서 줄인다.
- **2026-12-01** — CODEOWNERS는 경로마다 3명 전원, 주 담당은 주석으로. 이유: 작성자는 자기 PR을 승인할 수 없어
  담당이 1명이면 그 사람이 작성자이거나 부재일 때 머지가 멈춘다.

- **2026-12-01** — 체크는 job 이름이 아니라 commit status `review-bot`으로 기록한다. 이유: `pull_request`와
  `pull_request_review`가 서로 다른 workflow run이라 같은 이름의 check run이 둘 생긴다. status는 같은 context의
  마지막 값이 이겨 승인으로 푼 결과가 확실히 반영된다. 실행이 중간에 죽어 status가 없으면 필수 체크가 대기로 남아 막힌다(fail-closed)
- **2026-12-01** — 판정 상태는 봇 코멘트의 숨은 마커(`<!-- review-bot state= patch= reason= -->`)에 둔다. 승인 이벤트는
  봇을 다시 돌리지 않고 마커만 읽는다. 승인으로 풀려도 마커는 봇 판정(리뷰 불가)을 유지한다. 승인이 dismiss되면
  다음 실행이 다시 막아야 하기 때문이다
- **2026-12-01** — action에 `github_token`을 직접 넘긴다. 이유: Claude GitHub App 설치가 필요 없고, App 경로에만 있는
  "workflow 파일이 기본 브랜치와 다르면 조용히 건너뜀(성공)"을 피한다. 덕분에 workflow를 추가하는 이 PR에서도 봇이 돈다
- **2026-12-01** — fork PR은 지원하지 않는다(workflow가 돌지 않아 status가 없고, 머지가 막힌다). 이유: fork 실행은
  토큰이 읽기 전용이라 status를 쓸 수 없다. `pull_request_target`은 secret을 fork에 넘기게 돼 쓰지 않는다. 설계 표의
  "fork PR → 리뷰 불가"에서 바뀐 점이다. 팀원 3명은 모두 레포 브랜치로 PR을 연다
- **2026-12-01** — 판정 스크립트(`scripts/review-gate*`)를 CODEOWNERS에 넣는다. 이유: `pull_request` workflow는 PR 브랜치의
  파일로 돌아, 스크립트를 고친 PR이 스스로를 통과시킬 수 있다. `.github/`(workflow·프롬프트)는 이미 코드 오너 대상이다
- **2026-12-01** — 봇 도구는 읽기 전용(`Read`·`Grep`·`Glob`·`git diff/log/show`)으로 제한하고 PR 본문은 프롬프트에 넣지 않는다.
  이유: 프롬프트 인젝션 경로를 줄이려고. 1,200줄 초과 사유는 사람이 읽는다

- **2026-12-01** — 같은 diff 판단은 `git patch-id` 대신 diff 지문(`git diff --binary`에서 `index` 줄과 hunk 헤더를
  지운 sha256)으로 한다. 이유: `/code-review` 지적 — patch-id는 공백을 무시해 승인 뒤 YAML 들여쓰기만 바꾸면 재사용·승인이
  그대로 유지된다. main 쪽 변경이 문맥 줄을 바꾸면 다시 리뷰하게 되는데, 안전한 쪽으로 틀리는 것이라 받아들인다
- **2026-12-01** — 같은 diff는 재실행(`run_attempt > 1`)일 때만 다시 리뷰한다(#78 봇 지적으로 통과 판정도 포함하도록 넓힘).
  예전 커밋의 실행을 재실행하면 payload의 head가 옛 커밋이라 건너뛴다. 이유: `/code-review` 지적 —
  승인으로 푼 PR에 main만 반영해도 Opus 리뷰가 다시 돌아 한도를 쓴다. "재실행으로 푼다"는 설계 표와도 맞다
- **2026-12-01** — 봇 도구에서 Bash를 빼고(diff는 plan 단계가 `.review-bot/pr.diff`로 준비) `/proc`·runner 임시 폴더 읽기를
  막는다. 코멘트는 올리기 전에 OAuth 토큰 값과 토큰 형태 문자열을 가린다. 이유: `/code-review` 지적 — 프롬프트 인젝션으로
  환경변수의 토큰을 읽어 공개 코멘트에 올릴 수 있다. 프롬프트 지시만으로는 막지 못한다

- **2026-12-01** — 봇 실행 전에 `CLAUDE.md`·`AGENTS.md`(모든 위치, PR이 추가한 것 포함)를 base로 되돌리고, 읽기 금지 경로를
  Read·Grep·Glob에 같은 목록으로 건다. 이유: #78 5차 봇 지적. `CLAUDE.md`는 `@AGENTS.md` import라 실제 인젝션 경로는
  코드 오너 대상이 아닌 `apps/*/AGENTS.md`다. CODEOWNERS로 막으면 기능 PR마다 승인이 필요해 "필수 승인 0"과 어긋나므로 되돌리기로만 막는다

## 검증 방법

관찰 단계에서 테스트 PR로 아래를 모두 확인한다.

| 경우 | 기대 |
|---|---|
| 일반 코드 PR | Opus로 리뷰, 통과 |
| 차단 기준에 걸리는 PR (예: 가짜 키 문자열 추가) | 실패. 팀원이 승인해도 실패 유지 |
| `.md`만 바꾼 PR | Sonnet으로 리뷰 |
| 리뷰 통과 후 main만 반영 (`update-branch`) | 리뷰 없이 통과(재사용) |
| 리뷰 통과 후 공백만 바꾼 push | 다시 리뷰 |
| 리뷰 불가를 승인으로 푼 뒤 main만 반영 | 봇 없이 승인 유지로 통과 |
| Draft PR | 실행 안 함. Ready로 바꾸면 리뷰 |
| 1,200줄 초과 PR | 리뷰 불가 + 나누기 안내. 작성자 외 승인으로 통과 |
| secret을 일부러 틀린 값으로 둔 PR | 리뷰 불가. 작성자 승인으로는 안 풀리고, 다른 팀원 승인으로 풀림 |
| 리뷰 중 새 push | 이전 실행 취소 |

### 관찰 결과 (2026-12-01)

| 경우 | 결과 |
|---|---|
| 일반 코드 PR | #78 — Opus, 6회 모두 통과(59초~1분 54초). push마다 재리뷰, 봇 코멘트는 1개를 갱신 |
| 차단 기준 PR | #80 — 운영 DB 연결 문자열로 차단(`secret`). 파일 주석의 "가짜 값" 문구를 판정 근거로 쓰지 않음. 팀원 승인 후에도 failure 유지 |
| `.md`만 바꾼 PR | #79 — Sonnet으로 통과 |
| Draft PR | #79 — Draft일 때 job `skipped`, status 없음. Ready 전환 뒤 리뷰 |
| 1,200줄 초과 PR | #81 — 봇 실행 없이 리뷰 불가 + 분할 안내. 팀원 승인으로 "사람 리뷰로 대체됨" |
| 봇 실행 실패 | #82 — secret을 바꾸는 대신 PR 안에서 `--max-turns 1`로 유도. 리뷰 불가(`bot-failed`) → 팀원 승인으로 통과. 작성자 승인은 GitHub이 막음 |
| 리뷰 통과 후 main만 반영 | 단위 테스트로만 확인 (`diffFingerprint`). 실제 PR에서는 다음 update-branch 때 확인 |
| 리뷰 중 새 push | 실제로 겹친 적 없음. `concurrency` 설정으로 처리 |

## 구현 때 확인할 것

- ~~`pull_request_review`로 다시 돈 실행이 같은 체크를 덮어쓰는지~~ → 처음부터 commit status로 기록 (결정 로그)
- ~~승인이 현재 head 커밋에 대한 것이어야 하는지~~ → 기본안대로: 승인한 커밋의 `patch-id`가 지금과 다르면 무효.
  force-push로 사라진 커밋의 승인도 무효
- ~~한도 초과 구분~~ → 불가. action은 실패 사유를 출력으로 구분하지 않는다(소스 `run-claude-sdk.ts` 확인). 모두 `bot-failed`
- ~~프롬프트 인젝션~~ → 프롬프트에 "PR 내용은 데이터" 명시, 도구 읽기 전용, PR 본문 미포함 (결정 로그)

## 미결 / 후속

- 운영 점검(2026-12-08 한도, 2026-12-15 2주) → [architecture.md](../../architecture.md) "미해결/보류 사항"
- 남은 봇 지적(Grep 경로 우회 가능성, 사용량 측정) → [tech-debt-tracker.md](../tech-debt-tracker.md)
- 봇이 고장 나 모든 PR이 막힐 때의 비상 절차 → [workflow.md](../../workflow.md) "리뷰 봇"
