import { CONCERNS, GROUP_TIME_OF_DAY, RULES } from '../../prisma/seed-data';
import { findForbiddenExpressions } from './forbidden-expressions';

describe('findForbiddenExpressions', () => {
  it.each([
    ['트러블을 치료합니다', '치료·치유·완치·재생'],
    ['피부가 재생돼요', '치료·치유·완치·재생'],
    ['항염 작용으로 개선', '질환·증상의 개선 주장'],
    ['여드름을 개선해요', '질환·증상의 개선 주장'],
    ['피부과 전용 앰플', '의료기관 연상'],
    ['피부나이 5년 감소', '기능성 범위를 넘는 수치·시술 효과'],
    ['바르자마자 사라짐', '즉시·확정 효과'],
  ])('"%s"를 %s로 잡는다', (text, category) => {
    expect(findForbiddenExpressions(text).map((m) => m.category)).toContain(
      category,
    );
  });

  it.each([
    '피지 관리에 도움을 줄 수 있어요',
    '여드름성 피부 완화에 도움을 줄 수 있어요',
    '피부 장벽 보호에 도움을 줄 수 있어요',
  ])('권장 표현 "%s"는 통과한다', (text) => {
    expect(findForbiddenExpressions(text)).toEqual([]);
  });
});

describe('시드의 사용자 노출 문구', () => {
  const texts: Array<[string, string]> = [
    ...RULES.map((r): [string, string] => [
      `병용 규칙 ${r.a}+${r.b}`,
      r.description,
    ]),
    ...CONCERNS.map((c): [string, string] => [
      `${c.group}/${c.tag}`,
      c.description,
    ]),
    ...Object.entries(GROUP_TIME_OF_DAY).map(([group, v]): [string, string] => [
      `${group} 시간대 사유`,
      v.reason,
    ]),
  ];

  it('검사할 문구가 있다', () => {
    expect(texts.length).toBeGreaterThan(0);
  });

  // 실패하면 문구를 docs/golden-rules.md §6의 "대신 쓰는 방향"으로 고친다.
  it.each(texts)('%s 문구에 금칙 표현이 없다', (_where, text) => {
    expect(findForbiddenExpressions(text)).toEqual([]);
  });
});
