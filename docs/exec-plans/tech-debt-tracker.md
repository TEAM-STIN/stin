# 기술 부채 트래커

**기술 부채는 고금리 대출과 같다.** 이자가 쌓여 한꺼번에 갚는 것보다 조금씩 꾸준히
갚는 편이 낫다. 몰아서 정리하는 방식은 소규모 팀에서 확장되지 않는다.

## 쓰는 법

- 작업 중 발견한 부채를 **그 자리에서 고치지 못하면 여기 적는다.** 머릿속에 두지 않는다
- 관련 영역을 작업할 때 같이 처리한다
- 같은 항목이 반복해서 올라오면 [golden-rules.md](../golden-rules.md)나 린트 규칙으로 승격한다
- 처리한 항목은 지우지 말고 "해결"로 옮긴다 — 무엇이 왜 부채였는지가 기록으로 남는다

## 미해결

| 발견일 | 영역 | 내용 | 크기 |
|---|---|---|---|
| 2026-09-10 | api | `postinstall`의 `prisma generate`가 `DATABASE_URL`을 요구해서, `.env` 없이는 `pnpm install`이 실패한다. 지금은 문서와 CI env로 우회 중. 코드 생성에 접속 정보가 필요 없으므로 `prisma.config.ts`에서 기본값을 주는 편이 낫다 | S |

| 2026-12-01 | infra | 리뷰 봇 읽기 금지가 경로 앞부분 일치라 Grep에 `path: /`를 주고 glob으로 `proc/...`를 거르면 피할 가능성이 있다(#78 봇 지적). 토큰은 코멘트 전에 가려지지만 다른 값은 못 막는다. 금지 목록 대신 레포 안만 허용하는 방식 검토 | M |
| 2026-12-01 | infra | 리뷰 봇 실행의 turn 수·토큰을 기록하지 않아 2주 점검(2026-12-15)에서 상한을 조정할 근거가 없다. finish에서 action `execution_file`의 사용량을 job summary에 남긴다 | S |

크기: S = 30분 이내 · M = 반나절 · L = 하루 이상

## 해결

| 발견일 | 해결일 | 내용 |
|---|---|---|
| 2026-12-01 | 2026-12-01 | Windows 팀원 PC에서 web 테스트가 `Timeout waiting for worker to respond`로 실패했다. 진단 결과 가용 RAM ~622MB에서 다른 테스트와 겹칠 때만 재현되고 단독 실행·windows-latest CI는 통과 — 코드 문제 아님. 재현되면 `pool: 'threads'`부터 시도([016](active/016-windows-support.md)) |
| 2026-12-01 | 2026-12-01 | `log-destination.spec.ts`가 경로를 `/` 문자열로 비교해 Windows에서 실패했다(`/tmp/x` → `C:\tmp\x`). 기대값을 `path.join`·`resolve`로 만들고, 항상 통과하던 `not.toContain('apps/api/.logs')`를 정확한 경로 비교로 바꿈 |
| 2026-12-01 | 2026-12-01 | 새 세션에서 `$ship`(Codex)이 Skill 목록에 뜨는지 확인하지 못했다([014](completed/014-plan-and-ship-tools.md)). Codex를 새로 켜고 `$` 입력 시 목록 노출을 확인 |
| 2026-12-01 | 2026-12-01 | 새 세션에서 `/ship`(Claude Code)이 Skill 목록에 뜨는지 확인하지 못했다([014](completed/014-plan-and-ship-tools.md)). 새 세션에서 목록 노출을 확인 |
| 2026-09-10 | 2026-09-10 | `main.ts`의 기본 포트가 3000이라 README(3001)·`apps/web`과 충돌했다. 3001로 맞추고 `.env.example`에 `PORT`를 명시 |
| 2026-09-10 | 2026-09-10 | `api`의 `lint`가 `eslint --fix`라 검증이 아니라 자동 수정이었다. `--fix`를 `lint:fix`로 분리하고 `--max-warnings 0`을 걸었다. 켜자마자 `prisma.service.ts`의 Prettier 위반 2건이 드러나 함께 교정 |
| 2026-09-10 | 2026-09-10 | `apps/web`에 테스트 러너가 없어 `pnpm test`가 무조건 통과했다. Vitest + Testing Library 도입 |
| 2026-09-10 | 2026-09-10 | `turbo.json`에 `typecheck` 태스크가 없었다. 전 패키지에 추가하고 `pnpm verify`에 편입 |
| 2026-09-10 | 2026-09-10 | 디자인 시안(`.dc.html`)이 레포 밖에 있는데 `design-system.md`가 이를 근거로 참조했다. 시안 참조를 끊고 `design-system.md`를 값의 정본으로 자기완결화 |
