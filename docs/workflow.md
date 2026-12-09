# 작업 절차

한 작업을 시작해서 머지하기까지의 순서. 사람과 에이전트 모두 이 절차를 따른다.

## 0. 무엇을 읽고 시작하나

`AGENTS.md` → 이 문서 → 작업에 해당하는 하위 문서 순으로 읽는다.
`AGENTS.md`의 목차 표가 "무엇을 언제 읽는지"를 알려준다.

## 1. EXEC_PLAN 작성

여러 단계에 걸치거나 되돌리기 어려운 작업은 exec-plan을 먼저 쓴다.

`pnpm new-plan <슬러그> "<제목>"`으로 만든다. 다음 번호를 계산해 [TEMPLATE.md](exec-plans/TEMPLATE.md)를
`docs/exec-plans/active/<번호>-<슬러그>.md`로 복사하고 머리말을 채운다. 담을 것: 목표 / 변경할 파일 /
체크박스 하위 작업 / 결정 로그. 다른 브랜치와 번호가 겹치면 `check-docs`가 알려준다.

**써야 하는 경우** — 하나라도 해당하면:

- 새 의존성·새 스키마(마이그레이션)·새 API 엔드포인트
- 추천 엔진·성분 병용 규칙의 동작 변경
- 새 화면이나 사용자 흐름 추가 — Figma 시안의 구조와 확정된 값을 계획에 옮겨 둔다
  (시안은 정본이 아니다. [architecture.md](architecture.md))
- 여러 패키지(`web`·`api`·`types`)에 걸친 변경
- 한 PR로 끝나지 않거나, 중간에 사람의 결정이 필요한 작업

그 밖(오타·문구·값 조정·문서만 변경·기계적 일괄 수정)은 생략하고, PR 본문에 생략 이유를 한 줄 적는다.
목록 밖의 작업이라도 단계를 쪼개야 하거나 남길 결정이 있으면 쓴다. 목록에 해당하면 PR 본문이 길어도 생략하지 않는다.

## 2. 브랜치 또는 worktree에서 구현

`main`에서 직접 작업하지 않는다. 브랜치 이름 규칙은 [conventions.md](conventions.md).

**`main`에서는 커밋 자체가 막힌다.** 브랜치 보호만으로는 push 시점에야 막히는데,
그때는 이미 한참 작업한 뒤라 worktree 격리의 이점도 못 누린 상태다.
시작하는 순간에 막아야 규칙이 지켜진다.

실수로 `main`에서 시작했다면 수정 내용은 그대로 따라온다:

```bash
git switch -c feat/<슬러그>
```

동시에 여러 작업을 굴린다면 `git worktree`를 쓴다. 브랜치를 오가며 stash 하지 않아도 되고,
에이전트를 여러 개 돌릴 때 서로의 파일을 건드리지 않는다.

```bash
git worktree add ../stin-<이름> -b feat/<슬러그>
cd ../stin-<이름>
scripts/worktree-up.sh                 # 포트·DB 스키마 할당 + 서버 부팅
```

`worktree-up.sh`가 브랜치 이름에서 **결정적으로** 포트와 DB 스키마를 정한다.
같은 브랜치는 항상 같은 포트와 스키마를 받는다. `scripts/worktree-up.sh --dry-run`으로 미리 볼 수 있다.

- **포트는 겹칠 수 있다.** 해시로 40쌍 중 하나를 고르기 때문이다. 서버가 "포트 사용 중"으로 뜨지 않으면
  `STIN_WEB_PORT=3190 STIN_API_PORT=3191 scripts/worktree-up.sh`처럼 직접 넘긴다
- **DB 스키마는 겹치지 않는다.** 슬러그 뒤에 브랜치 전체 이름의 해시를 붙인다. 한글이 지워져
  슬러그가 같아지는 브랜치(`Todo-규칙-업데이트`·`Todo-포트-수정`)도 다른 스키마를 받는다

| 격리되는 것 | 방식 |
|---|---|
| 포트 | 브랜치 해시로 web/api 한 쌍 배정 (`main`은 3000/3001 고정) |
| DB | 컨테이너는 하나, **Postgres 스키마를 분리** (`wt_<슬러그>_<해시>`) |
| 로그 | worktree 디렉터리 안의 `.logs/`라 자동으로 분리됨 |

- `--setup-only`를 주면 설정만 하고 서버는 안 띄운다
- 이미 있는 `apps/api/.env`를 말없이 덮어쓰지 않는다. 직접 관리하던 파일이면
  반영할 값을 출력하고 멈춘다
- 작업이 끝나면 `git worktree remove ../stin-<이름>`. DB 스키마는 남으니
  정리하려면 `DROP SCHEMA <스키마> CASCADE` (이름은 `--dry-run` 출력)

## 3. 테스트 작성

테스트는 구현과 같은 PR에 넣는다. 다음 PR로 미루지 않는다.
무엇을 테스트하고 무엇을 생략하는지는 [testing.md](testing.md).

## 4. 검증 실행

```bash
pnpm verify   # 린트 · 타입체크 · 테스트 · 빌드 · 문서 검사 · 기존 마이그레이션 변경 검사
```

push 전에 통과시킨다. 실패를 남긴 채로 PR을 열지 않는다. Git 훅이 시점별로 나눠 돌린다:

| 시점 | 검사 |
|---|---|
| `pre-commit` | **`main` 브랜치 차단** + 스테이지된 파일 린트 + 전체 타입체크·테스트 |
| `commit-msg` | 커밋 메시지 형식 ([conventions.md](conventions.md)) |
| `pre-push` | `pnpm verify` 전체 |

커밋할 때마다 `pnpm verify`를 직접 돌릴 필요는 없다. 훅을 `--no-verify`로 우회하지 않는다.
우회해도 CI가 같은 검사를 돌려 PR에서 머지를 막는다.

## 5. 에이전트 사전 리뷰

PR을 열기 전에 `/code-review`로 스스로 검토하고, 나온 지적을 해소한다.

소규모 팀에서 사람 리뷰는 가장 희소한 자원이다. 기계가 먼저 걸러낸 뒤
사람은 **판단이 필요한 것만** 보게 한다.

**문서만 바뀐 PR은 `/code-review`를 생략해도 된다.** 생략하면 PR 본문 "검증"의 해당 항목에
"해당 없음 — 문서만 변경, 리뷰 봇 검토로 대체"라고 적는다. 기준은 둘 다 맞아야 한다:

- 바뀐 파일이 전부 `.md`다. 리뷰 봇이 문서 PR로 보는 기준(`scripts/review-gate-rules.mjs`의 `isDocsOnly`)과 같다
- 에이전트 지침이 없다. `AGENTS.md`·`CLAUDE.md`(하위 폴더 포함)·`.agents/skills/`·`.claude/`·`.github/review-bot/`을
  바꿨으면 `.md`라도 `/code-review`를 돌린다. 에이전트의 행동을 바꾸는 파일이라 코드처럼 본다

이유는 [architecture.md](architecture.md) "왜 문서만 바뀐 PR은 `/code-review`를 생략해도 되는가".

## 6. PR → 리뷰 → 머지

4~6단계(검증·사전 리뷰·PR 생성)는 `/stin-ship`(Claude Code) 또는 `$stin-ship`(Codex) Skill이 순서대로 실행한다
([SKILL.md](../.agents/skills/stin-ship/SKILL.md)). Skill은 순서만 담고 규칙은 이 문서와 [conventions.md](conventions.md)를
가리킨다. 위치와 이유는 [architecture.md](architecture.md)의 "왜 Skill을 .agents/skills에 두고 .claude/skills는 링크로 두는가".
`/ship`을 입력하면 레포 Skill이 아니라 Claude Code 기본 `/ship`이 돈다. 이름을 바꾼 이유는
[architecture.md](architecture.md) "왜 PR 마무리 Skill 이름을 `stin-ship`으로 바꿨는가".

- PR 본문에 exec-plan 링크를 넣는다. 생략했으면 생략 이유를 한 줄 적는다
- CI와 리뷰 봇(아래)이 실질적인 게이트다. 사람 승인은 민감 경로([team.md](team.md) "코드 오너")에만 필요하다.
  다른 팀원이 볼 수 있으면 서로 보고, 급하면 게이트를 믿고 머지한다
- 머지는 **merge commit**으로 한다. squash·rebase는 레포 설정에서 꺼져 있다 — 위에 쌓인 PR이 같은 변경을 다시 보여 주거나 충돌한다
- 머지하면 GitHub가 브랜치를 자동으로 지운다(`delete_branch_on_merge`). 그 브랜치 위에 쌓인 PR은 base가
  `main`으로 자동으로 바뀐다. 브랜치를 API(`git/refs`)로 직접 지우지 않는다 — 쌓인 PR이 닫힌다
- PR 브랜치가 `main`의 최신 커밋을 포함해야 머지된다(브랜치 보호 `strict`). 뒤처졌으면 `gh pr update-branch`로
  `main`을 반영하고 CI가 다시 통과한 뒤 머지한다
- 머지 후 exec-plan을 [docs/exec-plans/completed/](exec-plans/completed/)로 옮긴다

### Skill을 부르지 않고 PR을 만들 때

사람이 Skill을 부르지 않고 PR을 만들게 해도 Skill과 같은 순서를 따른다. 데스크톱 앱의 Create PR 버튼, "PR 만들어줘" 같은
요청이 여기에 해당한다. Skill은 사람만 부를 수 있게 막혀 있으니(`disable-model-invocation`·`allow_implicit_invocation`),
에이전트는 Skill을 호출하지 말고 [SKILL.md](../.agents/skills/stin-ship/SKILL.md)를 읽어 0~7단계를 그대로 따른다.
이유는 [architecture.md](architecture.md) "왜 Create PR 버튼으로 만들 때도 `stin-ship` 순서를 따르게 했는가".

### 리뷰 봇

Draft가 아닌 모든 PR을 Claude가 리뷰하고 status `review-bot`과 PR 코멘트를 남긴다. 이유는
[architecture.md](architecture.md) "왜 리뷰 봇이 리뷰하지 못하면 막고, 팀원 승인으로만 푸는가".

| 결과 | 푸는 법 |
|---|---|
| ✅ 통과 | — 참고 지적은 머지를 막지 않는다 |
| ⛔ 차단 | 차단 지적을 고쳐 push한다. 오탐이면 Actions에서 재실행한다. **승인으로는 풀리지 않는다** |
| ⚠️ 리뷰 불가 | 작성자가 아닌 팀원에게 Approve를 받는다. 봇 실행 실패라면 재실행을 먼저 해 본다 |

- 1,200줄 초과로 리뷰 불가가 되면 먼저 PR을 나눈다. 나눌 수 없으면 PR 본문에 이유를 적는다. 승인하는 팀원은 그 이유를 보고 판단한다
- 승인 뒤 diff가 바뀌면 승인은 무효다. main만 반영한 커밋(`gh pr update-branch`)은 diff가 같아 유지된다.
  단 main이 PR이 고친 줄 근처를 바꿨으면 diff가 달라져 다시 리뷰한다
- **봇 지적을 고치며 push를 여러 번 할 때는 `gh pr ready --undo`로 Draft로 돌렸다가, 다 고친 뒤 `gh pr ready`로 한 번만
  리뷰받는다.** Draft는 리뷰하지 않는다. 도입 PR #78은 이걸 안 해서 Opus를 6번 썼다
- 같은 diff는 push해도 다시 리뷰하지 않는다(한도 절약). 다시 리뷰받으려면 Actions에서 **최신 커밋의 `pull_request` 실행을 Re-run**한다.
  예전 커밋의 실행이나 승인으로 생긴 실행(`pull_request_review`)을 Re-run하면 다시 리뷰하지 않는다.
  재리뷰가 실패하면 통과였던 판정도 리뷰 불가가 된다(차단은 차단으로 남는다)
- **봇이 고장 나 모든 PR이 막힐 때:** workflow를 고치는 PR은 자기 브랜치의 workflow로 돌아서 고친 버전으로
  통과할 수 있다. 그래도 안 되면 admin이 브랜치 보호에서 `review-bot` 필수 체크를 잠시 뺀다. 뺀 사실과 복구 시각은
  architecture.md에 남긴다

## UI를 바꿨다면

렌더링을 브라우저로 직접 열어 390px 뷰포트에서 확인한다. 주소는 `http://localhost:<web 포트>`다.
기본 포트는 3000이고, worktree라면 `scripts/worktree-up.sh`가 출력한 web 포트를 쓴다.
가능하면 스크린샷을 PR에 붙인다.

"될 것이다"로 넘기거나 사람에게 확인을 떠넘기지 않는다. 쓸 수 있는 브라우저 도구가 없어
확인하지 못했다면 PR 본문에 그렇게 적는다.

## Windows에서 작업할 때

Windows도 지원 환경이다([architecture.md](architecture.md) "왜 Windows를 지원 환경으로 두는가"). 절차는 같고 다른 점만 적는다.

- **셸:** 명령은 PowerShell에서 돌린다. `.sh` 스크립트(`scripts/worktree-up.sh`)는 Git Bash에서 돌린다.
  git 훅은 Git for Windows가 알아서 bash로 돌린다
- **`.env` 복사:** README의 `cp` 대신 `Copy-Item .env.example .env`
- **준비물:** Docker Desktop은 WSL 2가 필요하다(설치 중에 안내가 나온다). pnpm 버전은 `package.json`의
  `packageManager`와 맞춘다. 다르면 `pnpm self-update <그 버전>`
- **줄바꿈:** `.gitattributes`가 LF로 고정한다. 그 전에 clone한 작업 폴더에는 CRLF 파일이 남는다
  (`git ls-files --eol | Select-String "w/crlf"`로 확인). **`git status`가 비어 있을 때만**
  `git rm -r --cached -q .` 후 `git reset --hard HEAD`로 다시 받는다. 커밋하지 않은 변경이 있으면 그 변경이 사라진다
- **경로:** 코드와 테스트에서 경로를 문자열로 이어 붙이거나 `/`로 비교하지 않는다. `path.join`·`resolve`를 쓴다
- **CI:** `verify (windows)` job이 Windows에서 lint·typecheck·test를 돈다. macOS에서만 통과하면 여기서 걸린다

## 남의 브랜치를 가져올 때

리뷰하거나 이어받을 때. `<브랜치>`는 예를 들어 `feat/harness-engineering`.

```bash
git fetch origin
git switch <브랜치>        # 원격 브랜치를 자동으로 추적한다
pnpm install               # 의존성이나 Git 훅이 바뀌었을 수 있다
```

머지된 뒤에 최신 `main`을 받을 때:

```bash
git switch main && git pull
```

### 반드시 지킬 것

- **처음 클론했다면 `.env`를 먼저 만든다.** 없으면 `pnpm install` 자체가 실패한다
  (`apps/api`의 postinstall이 `prisma generate`를 돌리며 `DATABASE_URL`을 요구한다).
  `cp apps/api/.env.example apps/api/.env` — 자세히는 [README](../README.md)
- **`pnpm install`을 건너뛰지 않는다.** Git 훅은 `pnpm install` 시점에 설치된다.
  건너뛰면 훅이 없는 채로 작업하게 되고, 커밋이 로컬에서 차단되지 않아
  CI에서만 깨진다
- 커밋하지 않은 변경이 있을 때 `git reset --hard`·`git checkout .`를 쓰지 않는다. 그 변경까지 사라진다.
  되돌릴 일이 있으면 파일 단위로 되돌린다(`git checkout -- <파일>`)
- 브랜치 전환 전에 `git status`로 확인하고, 작업 중이던 변경은 WIP 커밋으로 남긴다.
  `git stash`는 모든 worktree가 하나의 스택을 공유해서, 병렬 작업 중에는 남의 변경을 꺼낼 수 있다
- **에이전트 설정 파일은 따로 할 일이 없다.** `AGENTS.md` · `CLAUDE.md` ·
  `.agents/skills/`, `.claude/skills/`는 전부 레포에 커밋되어 있어서 pull하면 그대로 적용된다.
  `.claude/skills/<이름>`은 `.agents/skills/<이름>`을 가리키는 심볼릭 링크다. Windows에서는
  `git config core.symlinks true`로 clone해야 링크가 살아 있다
  작업 규칙을 개인 파일(`CLAUDE.local.md` 등)에 따로 적지 않는다 — 팀과 갈라진다.
  권한 허용 같은 개인 환경 설정(`.claude/settings.local.json`)은 괜찮다

### 리뷰할 때 보는 것

- CI가 green인가 (`gh pr checks`)
- exec-plan이 링크돼 있고 실제 변경이 계획과 맞는가. 생략했다면 생략 이유가 §1 기준에 맞는가
- 규칙 본문을 포인터 파일(`CLAUDE.md`)이나 Skill(`.agents/skills/`)에 복사하지 않았는가

## 정기 정리

에이전트는 레포에 **이미 있는 패턴을 복제한다.** 최적이 아닌 패턴도 그대로 번식하므로
드리프트는 막을 수 없고, 쌓이기 전에 걷어내는 수밖에 없다.

사람이 몰아서 치우는 방식은 소규모 팀에서 확장되지 않는다. 그래서 기계가 먼저 뽑는다.

```bash
pnpm gardening    # 언제든 직접 실행
```

매주 월요일 아침 CI가 같은 점검을 돌리고, 정리할 것이 있으면 `gardening` 라벨이
붙은 이슈를 연다. **이미 열린 점검 이슈가 있으면 새로 만들지 않고 댓글만 단다** —
이슈가 쌓이면 아무도 안 보게 되고, 그 순간 이 점검은 배경 소음이 된다.

### 점검하는 것

| 항목 | 왜 |
|---|---|
| 30일 넘게 방치된 기술 부채 | 안 할 거면 지운다. 남겨두기만 하면 목록이 소음이 된다 |
| 완료됐는데 `active/`에 남은 실행 계획 | `active/`가 실제 진행 중인 것만 담아야 의미가 있다 |
| `AGENTS.md`가 상한(100줄)에 근접 | 넘긴 뒤 급하게 쪼개면 구조가 나빠진다 |
| 짝이 되는 테스트가 없는 소스 | 전부 테스트하라는 뜻은 아니다. 판단하라는 뜻이다 |

### 사람이 하는 것

기계가 못 보는 건 사람이 본다. **10분을 넘기지 않는다** — 넘기면 이 점검 자체가
부담이 되어 건너뛰게 된다.

1. 이슈의 항목을 훑고 처리할 것과 지울 것을 정한다
2. `/code-review`를 최근 변경 전체에 한 번 돌린다
3. 나온 지적을 [exec-plans/tech-debt-tracker.md](exec-plans/tech-debt-tracker.md)에 적재한다
4. 같은 지적이 반복되면 아래 승격 규칙을 적용한다

## 피드백 승격 규칙

**리뷰에서 같은 지적이 두 번 나오면, 그때 고치고 끝내지 않는다.**
문서에 규칙으로 적거나 린트 규칙으로 만든다.

사람의 취향은 한 번 인코딩되면 그 뒤의 모든 코드에 자동으로 적용된다.
반복되는 지적을 매번 손으로 잡는 것은 확장되지 않는다.

승격 위치:
- 판단이 필요한 것 → [golden-rules.md](golden-rules.md)
- 기계가 판정할 수 있는 것 → 린트 규칙
- 되풀이되지만 지금 못 고치는 것 → [exec-plans/tech-debt-tracker.md](exec-plans/tech-debt-tracker.md)
