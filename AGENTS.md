# AGENTS.md

STIN 레포에서 작업하는 모든 에이전트의 진입점이다.

> **이 파일은 목차이지 백과사전이 아니다. 100줄을 넘기지 않는다.**
> 넘으면 내용을 `docs/` 하위 문서로 옮기고 여기엔 한 줄 포인터만 남긴다. 이유:
> ① 컨텍스트는 희소 자원이다 ② 지침이 너무 많으면 지침이 아니다
> ③ 거대 매뉴얼은 낡은 규칙의 무덤이 된다 ④ 단일 블롭은 기계적 점검이 불가능하다
>
> Codex는 이 파일을 직접 읽고, Claude Code는 `CLAUDE.md`(이 파일을 가리키는 포인터)로 읽는다.
> 규칙 본문을 `CLAUDE.md`나 Skill에 복사하지 않는다.

## 프로젝트

피부타입·피부고민 기반 스킨케어 **루틴** 추천 서비스. 모바일 앱 전용(디자인 기준 폭 390px). 앱 전환 중 — [015](docs/exec-plans/active/015-expo-app.md).

pnpm workspace 모노레포 — `apps/web`(Next.js 16) · `apps/api`(NestJS 11) · `packages/types`(공유 타입).
DB는 PostgreSQL + Prisma 7. 배포는 AWS EC2 + Nginx + Docker Compose.

## 무엇을 언제 읽나

| 문서 | 읽어야 할 때 |
|---|---|
| [docs/golden-rules.md](docs/golden-rules.md) | 코드를 쓰기 전에 |
| [docs/workflow.md](docs/workflow.md) | 작업을 시작할 때 (계획 → 구현 → 검증 → PR) |
| [docs/conventions.md](docs/conventions.md) | 커밋·브랜치·PR·네이밍이 필요할 때 |
| [docs/testing.md](docs/testing.md) | 테스트를 쓸 때 |
| [docs/requirements.md](docs/requirements.md) | 기능 범위·용어가 모호할 때 |
| [docs/business.md](docs/business.md) | 수익 모델·사업 주체·스토어 배포를 다룰 때 |
| [docs/team.md](docs/team.md) | 영역 담당을 확인하거나 작업·이슈를 배정할 때 |
| [docs/architecture.md](docs/architecture.md) | 결정의 배경이 필요할 때 / **새 결정을 남길 때** |
| [docs/design-system.md](docs/design-system.md) | UI를 만들 때 (색·타이포·radius 토큰) |
| [docs/functional-ingredients.md](docs/functional-ingredients.md) | 성분·추천 로직을 다룰 때 |
| [docs/references/](docs/references/) | Prisma·Next·Nest API가 기억과 다를 때 |
| [docs/exec-plans/active/](docs/exec-plans/active/) | 진행 중인 작업 계획 |
| [docs/drafts/](docs/drafts/) | 확정 전 기획 초안. **근거로 쓰지 않는다** — 확정되면 정식 문서로 옮기고 지운다 |
| [docs/generated/db-schema.md](docs/generated/db-schema.md) | 데이터 모델을 빠르게 훑을 때 (자동 생성 요약) |
| [apps/api/prisma/schema.prisma](apps/api/prisma/schema.prisma) | 데이터 모델의 **정본** |

`apps/web`·`apps/api` 파일을 고치기 전에 그 폴더의 AGENTS.md를 먼저 읽는다 — [apps/web/AGENTS.md](apps/web/AGENTS.md),
[apps/api/AGENTS.md](apps/api/AGENTS.md). Codex는 실행한 폴더까지의 AGENTS.md만 자동으로 읽는다.

## 항상 지키는 규칙

1. **여러 단계에 걸치거나 되돌리기 어려운 작업은 exec-plan부터 쓴다.** 기준은 [docs/workflow.md](docs/workflow.md) §1.
2. **`main`에서 직접 작업하지 않는다.** 브랜치 또는 worktree에서 한다.
   `main`에서는 커밋이 훅에 막힌다.
3. **동작이 바뀌는 변경에는 테스트를 같은 PR에 넣는다.** 기준과 예외는 [docs/testing.md](docs/testing.md).
4. **push 전에 `pnpm verify`를 통과시킨다.** 커밋 때는 훅이 린트·타입·테스트를, push 때는
   verify 전체를 돌린다. `--no-verify`로 우회하지 않는다. 우회해도 CI가 PR에서 다시 막는다.
5. **비밀값을 커밋하지 않는다.** `.env`는 `.gitignore`가 막으니 `git add -f`로 넘기지 않는다.
6. **결정을 내렸으면 [docs/architecture.md](docs/architecture.md)에 "왜"를 남긴다.** 코드만 남기지 않는다.
7. **레포 밖 지식에 의존하지 않는다.** 슬랙·구글독스·외부 시안에만 있는 합의는
   에이전트에게 존재하지 않는 것이다. 근거가 필요하면 먼저 레포로 옮긴다.
8. **PR은 앱의 Create PR 버튼으로 만들 때도 `stin-ship` Skill 순서를 따른다.** [docs/workflow.md](docs/workflow.md) §6.

## 자주 쓰는 명령

```bash
pnpm install
docker compose up -d                       # PostgreSQL
pnpm --filter web dev                      # http://localhost:3000
pnpm --filter api start:dev                # http://localhost:3001
pnpm verify                                # 린트·타입·테스트·빌드·문서 전체
pnpm lint / pnpm test / pnpm typecheck      # 개별
pnpm --filter api exec prisma migrate dev
pnpm --filter api exec prisma db seed
pnpm db:schema:doc                         # 스키마 요약 문서 재생성
pnpm gardening                             # 정기 정리 (드리프트 확인)
pnpm new-plan <슬러그> "<제목>"             # exec-plan 생성 (번호 자동)
scripts/worktree-up.sh                     # worktree 전용 포트·DB로 부팅
gh pr checks                               # 현재 PR의 CI 상태
gh run view --log-failed                   # 실패한 CI 로그
```

**서버가 왜 그러는지 알아야 할 때** — 사람에게 로그를 붙여달라고 하지 말고 직접 읽는다.

```bash
pnpm logs:errors                           # 에러만 (스택·수정 지침 포함)
pnpm logs:req <requestId>                  # 그 요청의 전 생애 (HTTP → SQL → 응답)
pnpm logs:slow                             # 500ms 초과 요청만
pnpm logs:tail [n]                         # 최근 n줄 (기본 50)
```

`.logs/api.jsonl`을 직접 `cat`하지 않는다. 수만 줄이라 컨텍스트만 쓰고 원인을 놓친다.
(Claude Code의 Read 도구는 `.claude/settings.json`이 `.logs/`·`.env`를 막는다. Bash `cat`은 막지 못한다.)
로그는 API 서버가 부팅될 때마다 비워진다.

## 막혔을 때

코드·문서·로그로 확인할 수 있는 것은 직접 확인하고 진행한다. 사람에게 묻는 것은
**제품 결정**(요구사항·디자인 값)뿐이다. 답을 기다리는 동안 그 결정과 무관한 작업은 계속한다.

- **요구사항이 갈린다** → [docs/requirements.md](docs/requirements.md) §10을 먼저 보고, 없으면 묻는다.
- **디자인 값이 문서에 없다** → 기존 토큰으로 표현되면 그걸 쓴다. 새 값이 필요하면 묻는다.
  Figma 시안에만 있는 값은 확정 전이다. 확정되면 `docs/design-system.md`와 토큰에 먼저 추가한다.
- **프레임워크 API가 기억과 다르다** → 묻지 말고 `docs/references/`와 `node_modules/`의 실제
  타입을 확인한다. 버전은 각 `package.json`이 정본이다.
- **규칙끼리 충돌한다** → 이 파일을 따라 진행하고, 충돌은 PR 본문이나 최종 보고에 적는다.
