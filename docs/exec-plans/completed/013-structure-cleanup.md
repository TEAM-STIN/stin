# 규칙 문서 구조 정리 (PR 4)

- 상태: 완료 — 2026-12-01 #62로 머지
- 브랜치: `docs/structure-cleanup`
- 관련 이슈: 없음
- 작성일: 2026-12-01

## 목표

에이전트가 읽는 문서에서 섞인 내용·중복·낡은 사실·매주 반복되는 경고가 빠진다.
`requirements.md` §10에는 아직 정하지 않은 것만 남고, 다른 문서가 쓰는 `§10-2` 같은 번호는 그대로 찾아진다.

## 배경

[010](010-harness-audit-fixes.md)의 후속 "PR 4". 2026-12-01 점검(W1 P7·P8·P9·P10)에서 나온 구조 문제다.

## 변경할 파일

| 파일 | 무엇을 |
|---|---|
| `docs/requirements.md` | §10을 미확정 항목만으로. 10-1~10-3은 같은 번호로 문서 끝 "확정된 항목"에 |
| `docs/business.md` | 새로 만듦. 구 §10-6 수익 모델, §10-7 사업 주체·배포 |
| `AGENTS.md`, `docs/architecture.md` | business.md 목차 추가, 구 §10-6 참조 교체 |
| `docs/design-system.md` | 컴포넌트 배치 중복을 `apps/web/AGENTS.md` 포인터로 |
| `docs/functional-ingredients.md` | 손으로 적은 건수·낡은 마이그레이션 이름 제거 |
| `docs/references/README.md` | 빈 체크리스트를 닫고 이유 기록 |
| `scripts/gardening.mjs`, `gardening-rules.mjs` (+test) | 빈 레퍼런스 경고 제거, shadcn 원본 제외, 판정 로직 분리 |
| `docs/workflow.md`, `scripts/worktree-up.sh` | 포트 겹침 정정·직접 지정, 스키마 이름 충돌 수정, `--dry-run` |
| `docs/exec-plans/TEMPLATE.md` | 검증 항목을 `pnpm verify`로 |
| `apps/*/README.md` | 프레임워크 보일러플레이트를 짧은 포인터로 |
| `.claude/launch.json` | api 구성 추가 |

## 하위 작업

- [x] requirements §10 분리와 참조 갱신
- [x] 중복 서술 정리 (design-system 컴포넌트 배치)
- [x] 낡은 사실 정정 (성분 문서 건수, worktree 포트, TEMPLATE 검증)
- [x] references 체크리스트 닫기, gardening 노이즈 제거
- [x] 앱 README, launch.json
- [x] 테스트 작성
- [x] `pnpm verify` 통과
- [x] 머지 후 completed로 이동

## 결정 로그

- **2026-12-01** — 확정된 §10-1~10-3은 지우지 않고 같은 번호로 문서 끝에 둠. 이유: `architecture.md`,
  `schema.prisma` 주석, 완료된 계획 6개가 `§10-2`처럼 번호로 참조한다. 특히 10-2의 탈퇴 처리 절차 표는
  아직 탈퇴 API가 없어 스키마 주석이 이 표를 정본으로 가리킨다.
- **2026-12-01** — 수익·사업 내용을 `business.md`로 분리함. 이유: AGENTS.md가 "요구사항이 갈리면 §10을
  먼저 보라"고 보내는데, §10의 절반이 법인·세무·광고 내용이었다. 기능 범위를 판단할 때 필요 없는 컨텍스트다.
- **2026-12-01** — `docs/references/`에 사본을 두지 않기로 함. 이유: 82일 동안 채우지 않았고 그사이
  `node_modules/next/dist/docs/`와 `apps/api/AGENTS.md`가 대신했다. 빈 체크리스트는 gardening이 매주
  같은 경고를 내게 만들었다. 사고가 나면 그 범위만 추려 둔다.
- **2026-12-01** — 컴포넌트 배치 규칙의 정본을 `apps/web/AGENTS.md`로 둠. 이유: 코드 구조 규칙이라
  그 패키지를 만질 때 자동으로 읽히는 쪽이 맞다. design-system.md는 값만 둔다.
- **2026-12-01** — `worktree-up.sh`에 포트 직접 지정(`STIN_WEB_PORT`·`STIN_API_PORT`)과 `--dry-run`을 추가함.
  이유: 포트가 40쌍 해시라 겹칠 수 있는데 우회법이 없었다. 처음엔 `WEB_PORT`를 그대로 존중하게 했다가,
  셸에 남은 값이 조용히 끼어든다는 `/code-review` 지적으로 전용 이름으로 바꿈.
- **2026-12-01** — worktree DB 스키마 이름에 브랜치 전체 이름의 해시를 붙임(`wt_<슬러그>_<해시>`).
  이유: 슬러그를 만들 때 한글이 지워져 `kkyom/Todo-규칙-업데이트`와 `kkyom/Todo-포트-수정`이 같은 스키마를 썼다
  (`/code-review` 지적). **기존 worktree는 다음 부팅 때 새 스키마를 받는다.** 예전 `wt_<슬러그>` 스키마는
  남으니 필요 없으면 `DROP SCHEMA`로 지운다. 포트도 같은 해시에서 뽑아 바뀔 수 있다.

## 검증 방법

- `pnpm verify` green (check-docs가 새 링크·business.md 도달성 확인)
- `scripts/worktree-up.sh --dry-run` → 스키마에 해시가 붙고 셸의 `WEB_PORT`는 무시됨
- `GARDENING_TODAY=2026-12-01 node scripts/gardening.mjs` → "비어 있는 외부 레퍼런스"가 없고
  `components/ui/`가 테스트 누락 목록에 없음
- `grep -rn "§10-6\|§10-7" docs AGENTS.md` → 옮긴 문서의 출처 표기 외에 없음

## 미결 / 후속

- `apps/web/AGENTS.md`의 "shadcn 추가는 PR로 올린다"는 의도 확인 전이라 그대로 둠
- 010·011·012·013은 머지 후 completed로 옮긴다
