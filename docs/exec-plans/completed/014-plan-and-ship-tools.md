# exec-plan 생성 스크립트와 /ship Skill (PR 5)

- 상태: 완료 — 2026-12-01 #63으로 머지
- 브랜치: `chore/plan-and-ship-tools`
- 관련 이슈: 없음
- 작성일: 2026-12-01

## 목표

exec-plan 생성과 PR 마무리가 사람·도구마다 다르지 않게 된다. `pnpm new-plan`은 누구나 같은 번호와 머리말로
계획을 만들고, `/ship`(Claude Code)·`$ship`(Codex)은 같은 Skill 파일로 PR 마무리 순서를 실행한다.

## 배경

[010](010-harness-audit-fixes.md)의 후속 "PR 5". 2026-12-01 점검(W2 M3)에서 반복 절차 두 개가 산문으로만
있다고 나왔다. 같은 날 PR 4개를 만들면서 `wip` 커밋 미정리, 완료 계획 체크박스 같은 실수가 PR 마무리 단계에서
반복됐다. 결정의 "왜"는 [architecture.md](../../architecture.md) "왜 Skill을 .agents/skills에 두고 .claude/skills는 링크로 두는가".

## 변경할 파일

| 파일 | 무엇을 |
|---|---|
| `scripts/new-plan.mjs`, `plan-rules.mjs` (+test) | 다음 번호 계산, 템플릿 복사, 머리말 채우기, 상대 링크 보정 |
| `scripts/check-docs.mjs`, `docs-rules.mjs` (+test) | exec-plan 번호 중복 검사 |
| `.agents/skills/ship/` | `/ship` Skill 정본과 Codex 정책 |
| `.claude/skills/ship` | 위 폴더를 가리키는 심볼릭 링크 |
| `package.json`, `AGENTS.md`, `docs/workflow.md`, PR 템플릿, `docs/architecture.md` | 명령·절차·결정 기록 |

## 하위 작업

- [x] `pnpm new-plan` 스크립트와 테스트 — 이 계획을 그 스크립트로 만들었다
- [x] exec-plan 번호 중복 검사
- [x] `/ship` Skill (Claude·Codex 공용)
- [x] 문서와 결정 기록
- [x] 테스트 작성
- [x] `pnpm verify` 통과
- [x] `/code-review` 통과
- [ ] 새 Claude Code 세션에서 `/ship`이 목록에 뜨는지 확인 (이 세션은 시작 때 Skill 목록을 읽었다)
      → 머지 시점까지 미확인. [tech-debt-tracker](../tech-debt-tracker.md)로 옮김
- [x] 머지 후 completed로 이동

## 결정 로그

- **2026-12-01** — exec-plan 생성은 Skill이 아니라 스크립트로 만듦. 이유: 판단이 필요 없는 결정적 작업이다.
  스크립트는 Cursor·사람도 쓰고 테스트할 수 있다.
- **2026-12-01** — 스크립트가 템플릿의 상대 링크를 한 단계 올림. 이유: 이 계획을 스크립트로 처음 만들자
  `check-docs`가 `tech-debt-tracker.md` 링크가 깨졌다고 막았다. 템플릿은 `exec-plans/`에, 복사본은 `active/`에
  있어서다. 지금까지는 계획을 쓸 때마다 손으로 고쳤던 것으로 보인다.
- **2026-12-01** — 번호 중복을 `check-docs`로 막음. 이유: 브랜치 두 개가 동시에 `pnpm new-plan`을 돌리면 같은
  번호를 받는다. 스크립트가 원격을 볼 수는 없으니 머지 전에 검사로 잡는다.
- **2026-12-01** — Skill 정본을 `.agents/skills/`에 두고 `.claude/skills/`는 링크로 둠. 이유: Codex는
  `.agents/skills`, Claude Code는 `.claude/skills`를 읽고 둘 다 심볼릭 링크 폴더를 공식 지원한다(각 공식 문서 확인).
- **2026-12-01** — `/code-review`에서 important 5건을 고침: Skill의 커밋 합치기를 브랜치 이름이 아니라 merge-base
  기준으로(로컬 `main`이 뒤처지면 남의 변경이 섞인다), 제목의 `$&` 특수 패턴, 작성일 UTC→로컬,
  detached HEAD일 때 브랜치 `HEAD` 기록, 템플릿 링크 보정을 경로 계산과 코드 제외로.
  `check-docs`가 Skill 파일의 링크도 검사하게 함.
- **2026-12-01** — (후속 PR) Cursor 지원을 뺌. 위 결정의 "Cursor도 쓸 수 있다"는 당시 전제다. 스크립트로 둔 이유(결정적 작업,
  테스트 가능)는 그대로 유효하다.
- **2026-12-01** — `/ship`은 머지와 계획 이동을 하지 않음. 이유: 머지는 사람의 결정이고, 계획 이동은 머지 뒤의 일이다.

## 검증 방법

- `pnpm verify` green
- `pnpm new-plan Bad_Slug` → 수정 지침과 함께 실패 (확인함)
- `docs/exec-plans/active/014-dup.md`를 만들고 `node scripts/check-docs.mjs` → 번호 중복 실패 (확인함)
- `.claude/skills/ship/SKILL.md`가 링크를 따라 읽힘 (확인함)
- 새 Claude Code 세션에서 `/ship`, Codex에서 `$ship`이 보이는지 — 사람이 확인 (2026-12-01 둘 다 확인함)

## 미결 / 후속

- ~~Windows에서 clone하면 심볼릭 링크가 일반 파일이 될 수 있다(`core.symlinks`). 팀원 환경이 macOS라 지금은 문제없음~~
  → 전제가 틀림. 2026-12-01 팀원 한 명이 Windows + Codex로 확인됨. Codex는 실제 폴더 `.agents/skills/`를 읽어 영향 없음.
  Windows 지원은 [016](../active/016-windows-support.md)
- ~~Cursor는 Skill을 쓰지 못한다. Cursor 사용자는 workflow.md 4~6단계를 직접 따른다~~ → 해소. 같은 날 Cursor 지원을 뺌
  ([architecture.md](../../architecture.md) "왜 Cursor 지원을 뺐는가")
