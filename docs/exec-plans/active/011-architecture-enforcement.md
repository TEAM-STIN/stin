# 아키텍처 강제 (api 레이어·커스텀 린트)

- 상태: 보류 — api 첫 도메인 모듈이 서는 즉시 착수
- 브랜치: `feat/architecture-enforcement` (착수 시 생성)
- 관련 이슈: 없음
- 작성일: 2026-12-01 ([001](../completed/001-harness-engineering.md) Phase 5에서 분리)

## 목표

레이어 의존 방향과 반복되는 리뷰 지적이 문서가 아니라 `pnpm verify`에서 막힌다.
역방향 import, 하드코딩 색상, 구조화되지 않은 로깅을 넣으면 수정 지침과 함께 실패한다.

## 배경

001에서 "나중에"가 아니라 시점을 못 박았다: api 첫 도메인 모듈이 서는 즉시.
2026-12-01 기준 `apps/api/src`에는 `app`·`common`·`logger`·`prisma`만 있어 강제할 레이어가 없다.
005~009는 스키마·타입 작업이었고 도메인 모듈을 만들지 않았다.

## 하위 작업

- [ ] STIN 레이어 정의 → `architecture.md`에 기록.
      `packages/types` → `prisma` → `service` → `controller` (역방향·건너뛰기 금지).
      `packages/types`는 아무것도 import하지 않는다
- [ ] `dependency-cruiser`로 기계적 강제 + CI 편입
- [ ] 커스텀 린트: 파일 크기 상한, 하드코딩 색상 금지, 구조화 로깅 강제
- [ ] 모든 커스텀 룰의 에러 메시지에 수정 지침 포함
- [ ] 반복되는 `/code-review` 지적을 린트 규칙으로 승격
- [ ] `pnpm verify` 통과

## 결정 로그

- **2026-12-01** — 001에서 분리함. 이유: 남은 Phase 하나 때문에 001이 active에 계속 남았다.

## 검증 방법

일부러 `controller`에서 `prisma`를 직접 import하고, `#fff`를 className에 넣고,
`console.log`를 api 소스에 넣은 뒤 `pnpm verify` → 각각 수정 지침과 함께 실패.

## 미결 / 후속

- 하드코딩 색상·`dark:`·`no-console`은 레이어가 없어도 걸 수 있다. 착수 조건과 별개로
  [010](../completed/010-harness-audit-fixes.md) 후속(기계 검사 승격)에서 먼저 처리할 수 있다.
