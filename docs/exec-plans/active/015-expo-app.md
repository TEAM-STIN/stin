# 프론트엔드를 Expo(React Native) 앱으로 전환

- 상태: 진행 중
- 브랜치: `docs/expo-app-plan` (이 계획 문서). 구현은 단계별 브랜치에서 한다
- 관련 이슈: 없음
- 작성일: 2026-12-01

## 목표

`apps/web`(Next.js)을 없애고 `apps/mobile`(Expo + expo-router)을 유일한 사용자 화면 코드로 둔다.
아래가 모두 참이면 끝난다.

- 온보딩 3화면(피부타입·고민·루틴 단계)이 iOS 시뮬레이터·Android 에뮬레이터에서 지금과 같은 흐름으로 동작한다
- 같은 코드의 Expo 웹 빌드가 브라우저에서 뜬다 (개발 편의용, 아래 "웹의 역할")
- Next.js 의존성·서버 컨테이너와 `apps/web` 디렉터리가 없다
- `pnpm verify`가 `apps/mobile`의 린트·타입체크·테스트를 돌리고 통과한다
- 문서·스크립트·훅이 `apps/web`을 더 이상 가리키지 않는다 (`check-docs`·`gardening` 통과)

스토어 제출(빌드·서명·심사)과 출시 후 웹 콘텐츠 페이지는 범위가 아니다. 별도 계획으로 쓴다.

## 배경

결정과 이유는 [architecture.md](../../architecture.md)의 "왜 프론트를 Expo(React Native) 앱 하나로 만드는가".
주력은 앱이다. 같은 팀원이 진행한 ev-flow 프로젝트(Expo 앱 App Store 출시)에서 얻은 교훈은 아래 결정 로그에
옮겨 둔다(레포 밖 지식에 의존하지 않기 위해, AGENTS.md 규칙 7).

### 웹의 역할

| 시기 | 웹에 두는 것 |
|---|---|
| 초반 개발 | 같은 코드의 Expo 웹 빌드. 브라우저로 빠르게 확인하는 개발 편의용이며 사용자 채널이 아니다. 웹 전용 기능을 만들지 않는다 |
| 출시 이후 | 콘텐츠 페이지: 개인정보처리방침, 지원, 소개, 계정 삭제 안내. **그리고 체험 입구**(2026-12-09): 웹 랜딩 → 추천 → 결과 → 제품 상세, 로그인 없음, 하단 탭 없음(requirements §5.12). 그 밖의 앱 화면은 운영 웹에 두지 않는다 |

## 단계 (PR 단위)

`apps/web`은 3단계가 끝날 때까지 남긴다. 이식 중 동작 비교 대상이다. 한 PR에 한 목적([conventions.md](../../conventions.md)).

### 1. 결정 기록과 계획 (이 PR)

- [x] architecture.md에 결정과 이유 기록
- [x] business.md §2의 "스토어 배포 방식"을 정한 것으로 이동
- [x] 이 exec-plan 작성

### 2. `apps/mobile` 골격과 하네스 연결

- [ ] Expo + expo-router + TypeScript로 생성. SDK 버전은 생성 시점 안정판, 정본은 `package.json`
- [ ] pnpm 모노레포에서 Metro가 `@stin/types`를 해석하는지 확인 (`metro.config.js`·`.npmrc` 필요 여부)
- [ ] 스타일: NativeWind. `docs/design-system.md` 토큰을 Tailwind 설정으로 옮김 (열린 결정 1)
- [ ] Pretendard를 `expo-font`로 로드
- [ ] 린트(`eslint-config-expo`)·타입체크·테스트(jest-expo + React Native Testing Library) 스크립트
- [ ] `turbo.json`·`.lintstagedrc.mjs`·CI 연결
- [ ] `apps/mobile/AGENTS.md` 작성, 루트 `AGENTS.md` 목차에 포인터 추가
- [ ] 커밋 스코프 `mobile` 추가 (`commitlint.config.mjs`·`docs/conventions.md`)
- [ ] 빈 화면이 iOS·Android·웹에서 뜨는 것 확인
- [ ] `pnpm verify` 통과

### 3. 온보딩 화면 이식

- [ ] `apps/web/lib/onboarding/*`·`lib/api/*`(순수 TS)와 테스트를 `apps/mobile/lib`으로 옮김. 순수 함수로 유지
- [ ] 공용 컴포넌트(`app-header`·`step-progress`·`select-card`·버튼·스위치)를 RN으로 작성
- [ ] 온보딩 3화면과 폼 컴포넌트, 테스트를 RNTL로 작성
- [ ] 레이아웃: 가로는 flex·퍼센트로 기기 폭을 채움. 360px·430px 기기에서 잘림·과한 여백 없는지 확인
- [ ] 접근성: Radix가 해주던 역할을 `accessibilityRole`·`accessibilityState`로 대체
- [ ] iOS·Android에서 끝까지 진행, 웹에서 뜨는지 확인, 스크린샷 첨부

### 4. 개발용 웹 배포 전환

- [ ] Next.js 서버 컨테이너 제거, Nginx `/`를 Expo 웹 정적 빌드 서빙으로 변경 (없는 경로는 `index.html`로 fallback)
- [ ] `scripts/worktree-up.sh`의 web 포트를 Expo dev 서버에 맞춤, `.claude/launch.json` 갱신

### 5. `apps/web` 제거와 문서 정리

- [ ] `apps/web` 삭제, lockfile 정리, `turbo.json`의 `.next` 출력 제거, `dependabot.yml` 갱신
- [ ] `scripts/check-docs.mjs`(앱 목록)·`scripts/gardening-rules.mjs`(`components/ui` 예외) 갱신
- [ ] 문서 갱신: 루트 `AGENTS.md`(프로젝트 설명·명령), `docs/design-system.md`, `docs/testing.md`,
      `docs/workflow.md`("UI를 바꿨다면"을 시뮬레이터·에뮬레이터 확인으로), `docs/team.md`, `docs/requirements.md` §1.3,
      `packages/types/src/index.ts` 주석, `docs/architecture.md` 시스템 구성 그림
- [ ] Next.js 전제였던 architecture 결정(Pretendard `next/font`, shadcn 최소 사용, shadcn 별도 커밋)에 대체됐다고 표시
- [ ] `pnpm verify`·`pnpm gardening` 통과, 이 계획을 `completed/`로 이동

## 변경할 파일

| 파일 | 무엇을 |
|---|---|
| `apps/mobile/**` | 새 앱 (2·3단계) |
| `apps/web/**` | 삭제 (5단계) |
| `turbo.json` · `.lintstagedrc.mjs` · `.github/workflows/ci.yml` · `commitlint.config.mjs` | 새 앱 연결 |
| `scripts/worktree-up.sh` · `scripts/check-docs.mjs` · `scripts/gardening-rules.mjs` | 경로·포트 |
| `.claude/launch.json` · `.github/dependabot.yml` | 경로·의존성 |
| `AGENTS.md` · `docs/*.md` | 5단계 목록 |

## 결정 로그

- **2026-12-01** — 사용자 화면은 Expo 앱 하나. 웹은 개발 편의용, 출시 후에는 콘텐츠 페이지만. 이유: architecture.md 해당 항목.
- **2026-12-01** — `packages/core`(웹·앱 공용 로직 패키지)는 만들지 않는다. 이유: 사용자 화면 코드가 하나라 공유할 상대가 없다.
  로직은 `apps/mobile/lib`의 순수 함수로 두어, 두 번째 소비자(콘텐츠 사이트·관리용 웹)가 생길 때 필요한 만큼만 옮긴다.
- **2026-12-01** — 앱 디렉터리 이름은 `apps/mobile`.
- **2026-12-01** — 390px은 디자인 기준 폭, 앱은 기기 폭(360~430px)을 채운다. 글자·간격·radius는 토큰 값 그대로.
  웹 빌드만 390px 프레임 유지. requirements §1.3·NFR-01과 architecture.md "왜 프론트를 모바일 전용 390px 고정으로 뒀는가"에 반영했다.
  `docs/design-system.md`의 레이아웃 설명은 앱 토큰을 옮기는 2단계에서 고친다.
- **2026-12-01** — 테스트는 jest-expo + React Native Testing Library. 이유: Expo가 공식 지원하는 조합이고, Vitest는 React Native
  모듈 변환을 기본 지원하지 않는다. ev-flow 앱에는 테스트가 없었지만 STIN은 동작 변경에 테스트를 요구한다(AGENTS.md 규칙 3).
- **2026-12-01** — ev-flow에서 옮겨 온 교훈: 나중에 `packages/core`처럼 앱 밖 폴더에서 React 훅을 import하게 되면,
  Metro가 `react`·`react-native`·`@tanstack/react-query`를 앱 폴더 기준으로만 해석하도록 `resolveRequest`를 설정해야 한다.
  기본 설정은 import한 파일 위치 기준으로 찾아 다른 사본을 잡고, Context(`QueryClientProvider`)가 끊긴다.
- **2026-12-09** — 출시 후 웹에 체험 입구(랜딩·추천·결과·제품 상세)를 둔다. 로그인 없음. 이유: architecture.md
  "왜 로그인·온보딩을 강제하지 않고 웹을 체험 입구로 두는가". 이 계획의 범위(전환)는 그대로이고, 체험 입구 화면은
  출시 준비 계획에서 다룬다.

### 열린 결정 (해당 단계 전에 정한다)

1. **NativeWind와 Tailwind 버전** (2단계, 기술 결정) — ev-flow는 NativeWind 4 + Tailwind 3을 썼다.
   생성 시점에 NativeWind가 Tailwind 4를 지원하는지 확인하고 정한다.
2. **카카오 로그인 방식** (인증 구현 전) — 네이티브 SDK 대 브라우저 OAuth + 딥링크 복귀. 백엔드 담당과 함께 정한다.
   웹에는 로그인이 없으므로(requirements FR-WEB-02) 앱만 고려한다.

## 검증 방법

- 2단계: `pnpm verify` 통과, iOS·Android·웹에서 빈 화면 확인
- 3단계: 온보딩 3화면을 iOS·Android에서 끝까지 진행, RNTL 테스트 통과
- 4단계: 웹 정적 빌드를 로컬 Nginx로 서빙해 새로고침·직접 URL 진입 확인
- 5단계: `git grep -n "apps/web"`이 `docs/exec-plans/completed/`와 결정 이력 외에서 나오지 않음

## 미결 / 후속

- **스토어 제출 계획** (별도): 빌드 방식(EAS 대 로컬 Release 빌드, ev-flow는 로컬 빌드로 제출), Apple/Google 조직 계정, 서명 키 관리, 심사 대응.
  계정 준비가 선행한다(business.md §2)
- **출시 후 웹 콘텐츠 페이지** (스토어 제출 계획에 포함): 개인정보처리방침·지원 URL은 App Store 제출 필수, 개인정보처리방침 URL은
  Google Play 제출 필수. Google Play는 앱 설치 없이 계정 삭제를 요청할 수 있는 웹 링크도 요구한다(탈퇴 정책은 requirements §10-2).
  만드는 방식은 그때 정한다 — Expo 웹 빌드에 콘텐츠 라우트만 남기는 안 대 별도 정적 사이트(`apps/site`).
  어느 쪽이든 사업자 정보는 architecture.md "왜 사업 주체를 새로 만들지 않고 기존 법인에 두는가"대로 한 곳의 상수를 앱과 함께 쓴다
- 배너 광고(business.md §1 F안): 앱이 주력이므로 모바일 광고 SDK로 검토
