# 외부 레퍼런스

STIN이 쓰는 프레임워크 API를 확인하는 곳을 안내한다.

지금은 사본을 두지 않고 확인할 위치만 안내한다. 나중에 사본을 두더라도 규칙이 아니라 참조다.

## 왜 필요한가

Next 16 · Prisma 7 · NestJS 11은 모두 파괴적 변경을 포함한 최신 버전이다. 에이전트가
기억에 의존하면 존재하지 않는 API를 쓴다. 실제로 Prisma 7에서 `datasource.url`이
제거된 건은 이미 사고로 겪었고 [architecture.md](../architecture.md)에 기록돼 있다.

## 사본을 두지 않기로 한 이유 (2026-12-01)

처음엔 `prisma7-llms.txt`·`nextjs16-llms.txt`·`nestjs11-llms.txt`를 채울 계획이었지만 82일 동안 채우지 않았고,
그사이 대체 경로가 생겼다. 빈 체크리스트는 gardening이 매주 같은 경고를 내는 배경 소음이 됐다.

- Next.js 16: `apps/web/node_modules/next/dist/docs/`에 번들된 가이드가 있다
- Prisma 7: 실제로 겪은 차이(`datasource.url` 제거)는 [apps/api/AGENTS.md](../../apps/api/AGENTS.md)에 있다
- 버전별 사본은 패키지를 올릴 때마다 낡는다. `node_modules`는 설치된 버전과 항상 같다

**기억과 다른 API 때문에 실제로 사고가 나면** 그때 그 범위만 추려 여기에 사본을 둔다.
전문을 통째로 넣지 않는다 — 컨텍스트 낭비다.

## 1차 소스

`node_modules/`의 실제 타입 정의가 항상 최종 근거다. `apps/web`의 경우
`apps/web/node_modules/next/dist/docs/`에 번들된 가이드가 있다 ([apps/web/AGENTS.md](../../apps/web/AGENTS.md) 참조).
