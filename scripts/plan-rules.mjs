// new-plan의 판정 로직. 파일 시스템을 건드리지 않는 순수 함수만 둔다.
// 진입 스크립트는 무조건 실행되고, 테스트는 이 모듈을 import한다 (docs-rules.mjs와 같은 이유).

import { posix } from 'node:path';

/** 계획 파일 이름에서 번호를 뽑는다. `013-structure-cleanup.md` → 13 */
export function planNumber(fileName) {
  const m = /^(\d{3})-.+\.md$/.exec(fileName);
  return m ? Number(m[1]) : null;
}

/** active·completed 전체에서 가장 큰 번호 다음 번호. 세 자리로 채운다. */
export function nextPlanNumber(fileNames) {
  const max = Math.max(0, ...fileNames.map(planNumber).filter((n) => n !== null));
  return String(max + 1).padStart(3, '0');
}

/** 슬러그는 소문자 영문·숫자·하이픈만. 파일 이름과 브랜치 이름에 그대로 쓰이기 때문이다. */
export function isValidSlug(slug) {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? '');
}

/** 로컬 시간대 기준 YYYY-MM-DD. toISOString()은 UTC라 KST 오전 9시 전에는 전날이 된다. */
export function localDate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 계획에 적을 브랜치. main이나 detached HEAD면 만들어야 할 브랜치 이름을 적는다. */
export function planBranch(currentBranch, slug) {
  return currentBranch === 'main' || currentBranch === 'HEAD' ? `feat/${slug}` : currentBranch;
}

/**
 * 템플릿(`docs/exec-plans/`)의 상대 링크를 복사본 위치(`docs/exec-plans/active/`) 기준으로 다시 계산한다.
 * URL·앵커·절대 경로와 코드(펜스·인라인) 안은 건드리지 않는다.
 */
export function rebaseLinks(markdown, fromDir = 'docs/exec-plans', toDir = 'docs/exec-plans/active') {
  let inFence = false;
  return markdown
    .split('\n')
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence;
        return line;
      }
      if (inFence) return line;
      // 백틱으로 나눈 조각 중 짝수 번째만 코드 밖이다.
      return line
        .split('`')
        .map((part, i) =>
          i % 2
            ? part
            : part.replace(/\]\(([^)\s]+)\)/g, (whole, target) => {
                if (/^(https?:|mailto:|#|\/)/.test(target)) return whole;
                const [path, anchor] = target.split('#');
                const rebased = posix.relative(toDir, posix.join(fromDir, path));
                return `](${rebased}${anchor !== undefined ? `#${anchor}` : ''})`;
              }),
        )
        .join('`');
    })
    .join('\n');
}

/**
 * TEMPLATE.md의 머리말 자리표시자를 채운다. 본문 절은 그대로 둔다.
 * 사용자 입력은 replacer 함수로 넣는다 — 문자열로 넘기면 `$&` 같은 특수 패턴이 해석된다.
 */
export function fillTemplate(template, { title, branch, date }) {
  return rebaseLinks(template)
    .replace(/^# <제목>$/m, () => `# ${title}`)
    .replace(/^- 상태: .*$/m, () => '- 상태: 진행 중')
    .replace(/^- 브랜치: .*$/m, () => `- 브랜치: \`${branch}\``)
    .replace(/^- 관련 이슈: .*$/m, () => '- 관련 이슈: 없음')
    .replace(/^- 작성일: .*$/m, () => `- 작성일: ${date}`);
}
