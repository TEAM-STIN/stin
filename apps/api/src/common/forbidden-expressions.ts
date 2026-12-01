// 사용자에게 보이는 문구의 의약품 오인 표현 검사.
//
// 규칙의 정본은 docs/golden-rules.md §6 표다. 여기는 그 표를 기계가 검사하는 형태로 옮긴 것이다.
// 표를 바꾸면 이 목록도 함께 고친다.
//
// 지금은 시드 문구만 테스트로 검사한다. LLM 리뷰 요약은 아직 사람이 점검하고,
// 그 기능을 만들 때 출력 가드로 이 함수를 쓴다.

export type ForbiddenExpression = {
  /** golden-rules §6 표의 분류 */
  category: string;
  pattern: RegExp;
};

export const FORBIDDEN_EXPRESSIONS: readonly ForbiddenExpression[] = [
  { category: '치료·치유·완치·재생', pattern: /치료|치유|완치|재생|나았/ },
  {
    category: '질환·증상의 개선 주장',
    pattern: /염증|항염|항균|살균|아토피|여드름을?\s*(개선|없애)/,
  },
  {
    category: '의료기관 연상',
    pattern: /병원용|피부과\s*전용|약국용|의사\s*추천/,
  },
  {
    category: '기능성 범위를 넘는 수치·시술 효과',
    pattern: /피부\s*나이|엑소좀|MTS/,
  },
  { category: '즉시·확정 효과', pattern: /바르자마자|100\s*%\s*개선/ },
];

export type ForbiddenMatch = { category: string; matched: string };

/** 문장에서 금칙 표현을 찾는다. 없으면 빈 배열. */
export function findForbiddenExpressions(text: string): ForbiddenMatch[] {
  const found: ForbiddenMatch[] = [];
  for (const { category, pattern } of FORBIDDEN_EXPRESSIONS) {
    const m = pattern.exec(text);
    if (m) found.push({ category, matched: m[0] });
  }
  return found;
}
