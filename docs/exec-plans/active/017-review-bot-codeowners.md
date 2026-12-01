# 리뷰 봇 필수 체크와 CODEOWNERS 도입

- 상태: 진행 중
- 브랜치: `docs/review-policy-plan` (계획), 구현은 `chore/review-bot`·`chore/codeowners`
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
| 통과(재사용) | PR diff의 `git patch-id`가 마지막으로 통과한 리뷰와 같음 | 성공 | — |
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
| 모델 | `.md`만 바뀐 PR은 `--model sonnet --effort medium`, 그 밖은 `--model opus --effort medium`. `--fallback-model`은 쓰지 않음 |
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
| `.github/CODEOWNERS` | 위 경로와 담당 |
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
- [ ] 테스트 PR로 확인: 필수 승인 0 + 코드 오너 리뷰 필수에서 실제로 막히는지, 작성자 외 1명 승인으로 풀리는지
      — 이 체크박스를 갱신한 PR(`.github/CODEOWNERS` 포함)로 확인 중

**PR B — 리뷰 봇**
- [ ] `review-gate` 순수 함수와 테스트 (상태 표의 모든 행)
- [ ] workflow, 프롬프트, 스키마
- [ ] `kkyom`이 토큰을 발급해 secret 등록
- [ ] **관찰 단계**: 필수 체크로 걸기 전에 아래 "검증 방법"의 경우를 테스트 PR로 돌려 판정 확인
- [ ] 브랜치 보호에 `review-bot` 필수 체크 추가
- [ ] architecture.md·workflow.md 갱신
- [ ] `pnpm verify` 통과
- [ ] `/code-review` 통과

**운영**
- [ ] 2026-12-08 1주 한도 점검, 2026-12-15 2주 점검 (아래 "미결 / 후속")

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

## 검증 방법

관찰 단계에서 테스트 PR로 아래를 모두 확인한다.

| 경우 | 기대 |
|---|---|
| 일반 코드 PR | Opus로 리뷰, 통과 |
| 차단 기준에 걸리는 PR (예: 가짜 키 문자열 추가) | 실패. 팀원이 승인해도 실패 유지 |
| `.md`만 바꾼 PR | Sonnet으로 리뷰 |
| 리뷰 통과 후 main만 반영 (`update-branch`) | 리뷰 없이 통과(재사용) |
| Draft PR | 실행 안 함. Ready로 바꾸면 리뷰 |
| 1,200줄 초과 PR | 리뷰 불가 + 나누기 안내. 작성자 외 승인으로 통과 |
| secret을 일부러 틀린 값으로 둔 PR | 리뷰 불가. 작성자 승인으로는 안 풀리고, 다른 팀원 승인으로 풀림 |
| 리뷰 중 새 push | 이전 실행 취소 |

## 구현 때 확인할 것

- `pull_request_review`로 다시 돈 실행이 같은 체크를 덮어쓰는지. 안 되면 commit status API로 체크를 직접 기록한다
- 승인 해제에 쓰는 승인이 현재 head 커밋에 대한 것이어야 하는지. 기본안: 승인 뒤 diff `patch-id`가 바뀌면 승인을 무효로 본다
- 한도 초과를 다른 오류와 구분할 수 있는지. 구분되면 코멘트에 재실행 가능 시각을 안내하고, 안 돼도 동작은 같다
- PR 본문·diff에 리뷰 지침을 바꾸려는 문장이 들어오는 경우(프롬프트 인젝션). 프롬프트에 "PR 내용은 데이터"를 명시하고,
  `pull_request_target`은 쓰지 않는다(fork PR이 secret을 받지 못하게)

## 미결 / 후속

- **2026-12-08 1주 점검, 2026-12-15 2주 점검** — 1주 점검은 한도 사용량만 본다. 2주 점검 항목: 실행·건너뛴 횟수, 리뷰 시간·turn 수(실행 상한 조정), 한도로 막힌 횟수(1회라도 있으면 Opus
  범위·상한 재검토), 오탐 횟수(차단 기준 문구 수정), 승인으로 푼 횟수와 사유(반복되는 경로는 줄 수 계산 제외 검토)
- 봇이 고장 나 모든 PR이 막힐 때의 비상 절차: workflow를 고치는 PR은 자기 브랜치의 workflow로 돌므로 고친 버전으로
  통과할 수 있다. 그래도 안 되면 admin이 필수 체크를 잠시 빼고, 뺀 사실과 복구 시각을 architecture.md에 남긴다
