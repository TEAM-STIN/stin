import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  fillTemplate,
  isValidSlug,
  localDate,
  nextPlanNumber,
  planBranch,
  planNumber,
  rebaseLinks,
} from './plan-rules.mjs';

describe('nextPlanNumber', () => {
  it('active·completed를 통틀어 가장 큰 번호 다음', () => {
    assert.equal(nextPlanNumber(['009-a.md', '013-b.md', '002-c.md', 'TEMPLATE.md', '.gitkeep']), '014');
  });

  it('계획이 하나도 없으면 001', () => {
    assert.equal(nextPlanNumber(['.gitkeep']), '001');
  });
});

describe('planNumber', () => {
  it('번호가 없는 파일은 무시한다', () => {
    assert.equal(planNumber('TEMPLATE.md'), null);
    assert.equal(planNumber('012-enforce-doc-rules.md'), 12);
  });
});

describe('isValidSlug', () => {
  it('소문자·숫자·하이픈만 허용', () => {
    assert.ok(isValidSlug('onboarding-screen-2'));
    for (const bad of ['', undefined, 'Onboarding', 'a_b', '온보딩', '-a', 'a--b']) {
      assert.ok(!isValidSlug(bad), bad);
    }
  });
});

describe('fillTemplate', () => {
  const template = [
    '# <제목>',
    '',
    '- 상태: 진행 중 / 보류 / 완료',
    '- 브랜치: `feat/<슬러그>`',
    '- 관련 이슈: #<번호>',
    '- 작성일: YYYY-MM-DD',
    '',
    '## 목표',
  ].join('\n');

  it('제목에 $&·$1 같은 특수 패턴이 있어도 그대로 넣는다', () => {
    const out = fillTemplate(template, { title: "가격 $& $1 $' 표시", branch: 'b', date: 'd' });
    assert.match(out, /^# 가격 \$& \$1 \$' 표시$/m);
  });

  it('머리말 자리표시자를 채우고 본문은 그대로 둔다', () => {
    const out = fillTemplate(template, { title: '온보딩', branch: 'feat/onboarding', date: '2026-12-01' });
    assert.equal(
      out,
      [
        '# 온보딩',
        '',
        '- 상태: 진행 중',
        '- 브랜치: `feat/onboarding`',
        '- 관련 이슈: 없음',
        '- 작성일: 2026-12-01',
        '',
        '## 목표',
      ].join('\n'),
    );
  });
});

describe('rebaseLinks', () => {
  it('템플릿 위치 기준 링크를 active/ 기준으로 다시 계산한다', () => {
    assert.equal(
      rebaseLinks('[트래커](tech-debt-tracker.md) [구조](../architecture.md#왜) [외부](https://x.y) [절](#목표)'),
      '[트래커](../tech-debt-tracker.md) [구조](../../architecture.md#왜) [외부](https://x.y) [절](#목표)',
    );
  });

  it('코드 안의 ](...)는 건드리지 않는다', () => {
    const md = ['`[a](b.md)` 예시', '```', '[c](d.md)', '```'].join('\n');
    assert.equal(rebaseLinks(md), md);
  });
});

describe('localDate', () => {
  it('로컬 시간대 날짜를 쓴다', () => {
    assert.equal(localDate(new Date(2026, 11, 2, 8, 30)), '2026-12-02');
  });
});

describe('planBranch', () => {
  it('main·detached HEAD면 만들 브랜치 이름을 적는다', () => {
    assert.equal(planBranch('main', 'x'), 'feat/x');
    assert.equal(planBranch('HEAD', 'x'), 'feat/x');
    assert.equal(planBranch('docs/y', 'x'), 'docs/y');
  });
});
