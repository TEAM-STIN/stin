---
name: stin-ship
description: 작업 브랜치를 PR로 마무리한다. 커밋 정리, pnpm verify, 코드 리뷰 반영, PR 본문 작성, PR 생성(이미 있으면 갱신)까지. Skill 호출은 사람이 /stin-ship(Claude Code) 또는 $stin-ship(Codex)로 할 때만. 사람이 다른 방법(Create PR 버튼 등)으로 PR을 요청하면 에이전트는 호출하지 말고 이 파일을 읽어 따른다.
disable-model-invocation: true
---

# /stin-ship — PR 마무리

이 Skill은 **순서만** 담는다. 규칙 본문은 아래 링크한 문서에 있고, 여기에 복사하지 않는다.
문서와 이 Skill이 다르면 문서를 따르고, 이 Skill을 고친다.

PR을 머지하거나 exec-plan을 completed로 옮기는 일은 하지 않는다. 그건 머지한 뒤 사람이 한다.

## 0. 시작 전 확인

- 브랜치 규칙은 [AGENTS.md](../../../AGENTS.md) "항상 지키는 규칙" 2번. `main`이면 여기서 멈추고 알린다.
- `git status`로 커밋하지 않은 변경을 확인한다. 변경을 되돌릴 때의 규칙은
  [docs/workflow.md](../../../docs/workflow.md) "남의 브랜치를 가져올 때 → 지킬 것".
- 이 작업과 무관한 변경·추적 안 되는 파일은 그대로 둔다. 지우지도, 커밋에 넣지도 않는다.
  커밋할 때는 `git add -A` 대신 파일을 지정하고, 무엇을 남겨 뒀는지 7단계 보고에 적는다.
- 이 브랜치로 열린 PR이 이미 있는지 본다. 있으면 5·6단계에서 새로 만들지 않고 그 PR을 고친다.

  ```bash
  gh pr view --json number,baseRefName,url   # 실패하면 아직 PR 없음
  ```

## 1. 계획 확인

[docs/workflow.md](../../../docs/workflow.md) §1 기준으로 exec-plan이 필요한 작업인지 본다.

- 필요하면 `docs/exec-plans/active/`에 이 브랜치의 계획이 있는지 확인하고, 하위 작업 체크박스를 실제 상태로 맞춘다.
  "머지 후 completed로 이동"처럼 머지 뒤의 일은 체크하지 않는다.
- 없으면 `pnpm new-plan <슬러그> "<제목>"`으로 만들어 채운다.
- 생략 대상이면 PR 본문에 넣을 생략 이유 한 줄을 준비한다.
- 결정을 내렸다면 [docs/architecture.md](../../../docs/architecture.md)에 "왜"가 있는지 본다 (AGENTS.md 규칙 6).

## 2. base 브랜치 고르기

기본은 `main`이다. 이 브랜치가 아직 머지되지 않은 다른 PR 브랜치 위에서 시작했다면 그 브랜치가 base다.

```bash
gh pr list --state open --json number,headRefName
git merge-base --is-ancestor origin/<그 브랜치> HEAD && echo "그 위에 쌓임"
```

쌓인 PR이면 PR 본문 맨 위에 머지 순서를 적는다.

## 3. 커밋 정리

`wip` 같은 임시 커밋이 있으면 base 이후의 커밋을 하나로 합친다. 브랜치 이름이 아니라 **merge-base**로
돌아가야 한다. 로컬 `main`이 뒤처져 있으면 브랜치 이름으로 돌아갔을 때 남의 변경까지 이 커밋에 섞인다.

```bash
git fetch origin
git reset --soft "$(git merge-base origin/<base> HEAD)"   # 작업 내용은 스테이지에 그대로 남는다
git commit                                                  # 훅을 거친다
```

이 브랜치의 커밋이 **전부** 하나로 합쳐진다. 나눠 두고 싶은 커밋이 있으면 합치지 말고 `wip`만 고친다.
커밋 메시지와 훅 우회 금지는 [docs/conventions.md](../../../docs/conventions.md) "커밋 메시지",
[docs/workflow.md](../../../docs/workflow.md) §4.

## 4. 검증과 리뷰

1. `pnpm verify`를 통과시킨다. 실패하면 고치고 다시 돌린다.
2. 쓰는 도구의 코드 리뷰를 돌린다 (Claude Code: `/code-review`). 지적은 고치거나, 고치지 않는 이유를 PR 본문에 적는다.
   문서만 바뀐 PR이면 생략할 수 있다. 기준과 PR 본문 문구는 [docs/workflow.md](../../../docs/workflow.md) §5.
3. 고쳤으면 1로 돌아간다.

## 5. PR 본문

[.github/pull_request_template.md](../../../.github/pull_request_template.md)를 채운다.
PR이 이미 있으면 템플릿이 아니라 현재 본문(`gh pr view --json body -q .body`)에서 시작해, 바뀐 부분만 고친다.
사람이 고쳐 둔 내용을 덮어쓰지 않기 위해서다.
문체는 [docs/conventions.md](../../../docs/conventions.md) "PR 본문·코멘트는 개조식으로 쓴다"를 따른다.

- "실행 계획"에는 계획 링크나 생략 이유를 적는다.
- "검증" 체크박스는 **실제로 한 것만** 체크한다. 해당 없는 항목은 "해당 없음"이라고 적는다.
- 리뷰에서 나온 지적과 처리 결과를 적는다.
- 사람이 해야 하는 일(레포 설정 변경 등)이 있으면 "리뷰 포인트"에 따로 적는다.

본문은 파일로 써서 넘긴다 (`--body-file`). 셸 인자로 긴 본문을 넘기면 따옴표가 깨진다.

## 6. push와 PR 생성

```bash
git push -u origin HEAD                 # 커밋을 다시 썼다면 --force-with-lease
                                        # 이미 origin과 같으면 건너뛴다

# PR이 없을 때
gh pr create --base <base> --title "<커밋 제목과 같은 규칙>" --body-file <본문 파일>
# PR이 이미 있을 때 — gh pr create는 실패한다. 제목은 커밋 제목이 바뀐 경우에만 넘긴다
gh pr edit <번호> --body-file <본문 파일> [--title "<새 제목>"]

gh pr checks                            # CI 상태
```

이미 있는 PR의 base가 2단계에서 고른 base와 다르면 `gh pr edit <번호> --base <base>`로 맞춘다.

## 7. 보고

PR 주소, CI 상태, 사람이 해야 할 일, 머지 순서(쌓인 PR이면)를 짧게 알린다.
