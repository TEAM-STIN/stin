// gardening의 판정 로직. 파일 시스템을 건드리지 않는 순수 함수만 둔다.
// 진입 스크립트에 "직접 실행될 때만 main()" 가드를 두면 심볼릭 링크 경로에서 조용히 건너뛰므로,
// 테스트할 로직은 이 모듈로 뺀다 (docs-rules.mjs와 같은 이유).

/** 기술 부채가 이 일수를 넘기면 들춰낸다. */
export const STALE_DEBT_DAYS = 30;

/** tech-debt-tracker의 "미해결" 표에서 행을 뽑는다. */
export function parseDebtRows(markdown) {
  const section = markdown.split('## 미해결')[1]?.split('## 해결')[0] ?? '';
  const rows = [];
  for (const line of section.split('\n')) {
    const m = /^\|\s*(\d{4}-\d{2}-\d{2})\s*\|\s*([^|]+?)\s*\|\s*(.+?)\s*\|\s*([SML])\s*\|$/.exec(
      line.trim(),
    );
    if (m) rows.push({ date: m[1], area: m[2], what: m[3], size: m[4] });
  }
  return rows;
}

/** 오늘 기준으로 며칠 지났는지. */
export function daysSince(date, today) {
  const ms = Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`);
  return Math.floor(ms / 86_400_000);
}

/** 방치 기준을 넘긴 항목만 남긴다. */
export function staleDebt(rows, today, maxDays = STALE_DEBT_DAYS) {
  return rows
    .map((r) => ({ ...r, age: daysSince(r.date, today) }))
    .filter((r) => r.age >= maxDays)
    .sort((a, b) => b.age - a.age);
}

/** 실행 계획의 체크박스를 센다. 전부 끝났으면 completed로 옮길 때다. */
export function countCheckboxes(markdown) {
  const done = (markdown.match(/^- \[x\]/gim) ?? []).length;
  const open = (markdown.match(/^- \[ \]/gim) ?? []).length;
  return { done, open, complete: open === 0 && done > 0 };
}

/** 소스 파일에 짝이 되는 테스트가 있는지. */
export function hasSiblingTest(file, siblings) {
  const base = file.replace(/\.(ts|tsx)$/, '');
  return siblings.some((s) => s === `${base}.spec.ts` || s === `${base}.test.ts` || s === `${base}.test.tsx`);
}

/**
 * shadcn 생성물인가. testing.md "테스트하지 않아도 되는 것"에 해당하므로 테스트 누락으로 세지 않는다.
 * 매주 같은 파일이 올라오면 점검 결과가 배경 소음이 된다.
 */
export function isShadcnOriginal(relPath) {
  return relPath.replaceAll('\\', '/').startsWith('apps/web/components/ui/');
}
