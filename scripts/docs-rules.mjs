// check-docs의 판정 로직. 파일 시스템을 건드리지 않는 순수 함수만 둔다.
//
// 왜 분리했나: check-docs.mjs는 실행되면 바로 검사하고 종료하는 진입 스크립트다.
// 테스트가 import하려고 "직접 실행될 때만 main()" 가드를 두면, 심볼릭 링크 경로로
// 실행될 때 가드가 어긋나 아무 검사 없이 0으로 끝난다. 진입 스크립트는 무조건 실행하고,
// 테스트할 로직은 이 모듈로 뺀다.

/**
 * HTML 주석 안에 들어간 마크다운 헤딩을 찾는다.
 * 템플릿 예시 주석 바로 아래에 결정을 덧붙이다 보면 주석이 닫히지 않은 채 실제 내용을 삼킨다.
 * 렌더링에서 사라지므로 사람 리뷰어는 그 내용을 보지 못한다.
 * 코드 블록·인라인 코드 안의 `<!--`는 주석이 아니므로 건너뛴다.
 */
export function headingsInComments(text) {
  const found = [];
  let inComment = false;
  /** 열린 코드 펜스 표시 (예: "```", "~~~~"). 없으면 null */
  let fence = null;
  text.split('\n').forEach((line, i) => {
    if (!inComment) {
      const m = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
      if (m) {
        const mark = m[1];
        if (fence === null) fence = mark;
        else if (mark[0] === fence[0] && mark.length >= fence.length && line.trim() === mark) fence = null;
        return;
      }
      if (fence !== null) return;
    }
    let rest = line;
    let checked = false;
    while (rest.length) {
      if (inComment) {
        // HTML은 백틱과 상관없이 첫 `-->`에서 주석을 닫는다.
        if (!checked && /^\s{0,3}#{1,6}\s/.test(rest)) found.push({ line: i + 1, text: rest.trim() });
        checked = true;
        const end = rest.indexOf('-->');
        if (end < 0) break;
        inComment = false;
        rest = rest.slice(end + 3);
      } else {
        rest = rest.replace(/(`+).+?\1/g, '');
        const start = rest.indexOf('<!--');
        if (start < 0) break;
        inComment = true;
        checked = true;
        rest = rest.slice(start + 4);
      }
    }
  });
  return found;
}

/**
 * 하위 AGENTS.md 옆의 CLAUDE.md가 `@AGENTS.md` 포인터인지 판정한다.
 * 루트에 CLAUDE.md가 있으면 Claude Code는 하위 AGENTS.md를 자동으로 읽지 않으므로
 * 포인터가 없는 패키지의 규칙은 Claude에만 빠진다.
 * @param {string | null} claudeText 같은 디렉터리 CLAUDE.md 내용. 없으면 null
 * @returns {'ok' | 'missing' | 'not-pointer'}
 */
export function claudePointerStatus(claudeText) {
  if (claudeText === null) return 'missing';
  return claudeText.replace(/^\uFEFF/, '').trim() === '@AGENTS.md' ? 'ok' : 'not-pointer';
}

/**
 * exec-plan 번호 중복을 찾는다. 브랜치 두 개가 동시에 `pnpm new-plan`을 돌리면 같은 번호를 받는다.
 * 먼저 머지된 쪽이 번호를 갖고, 나중 쪽이 번호를 올려야 한다.
 * @param {string[]} fileNames active·completed의 파일 이름
 * @returns {Array<{ number: string, files: string[] }>}
 */
export function duplicatePlanNumbers(fileNames) {
  const byNumber = new Map();
  for (const f of fileNames) {
    const m = /^(\d{3})-.+\.md$/.exec(f);
    if (!m) continue;
    byNumber.set(m[1], [...(byNumber.get(m[1]) ?? []), f]);
  }
  return [...byNumber]
    .filter(([, files]) => files.length > 1)
    .map(([number, files]) => ({ number, files: files.sort() }));
}
