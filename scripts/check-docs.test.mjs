import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { claudePointerStatus, duplicatePlanNumbers, headingsInComments } from './docs-rules.mjs';

describe('headingsInComments', () => {
  it('닫히지 않은 템플릿 주석이 삼킨 결정 헤딩을 찾는다', () => {
    const md = ['## 결정', '', '<!-- 예:', '', '### 왜 EC2인가', '본문', '-->'].join('\n');
    assert.deepEqual(headingsInComments(md), [{ line: 5, text: '### 왜 EC2인가' }]);
  });

  it('한 줄 주석과 헤딩이 없는 주석은 통과한다', () => {
    const md = ['<!-- schema-hash: abc -->', '## 진짜 헤딩', '<!--', '그냥 문장', '-->'].join('\n');
    assert.deepEqual(headingsInComments(md), []);
  });

  it('주석이 닫힌 뒤의 헤딩은 잡지 않는다', () => {
    const md = ['<!--', '메모', '--> 뒤 문장', '### 밖의 헤딩'].join('\n');
    assert.deepEqual(headingsInComments(md), []);
  });

  it('코드 블록 안의 <!-- 는 주석으로 보지 않는다', () => {
    const md = ['```html', '<!-- 예시', '```', '### 헤딩'].join('\n');
    assert.deepEqual(headingsInComments(md), []);
  });

  it('인라인 코드 안의 <!-- 는 주석으로 보지 않는다 (백틱 여러 개 포함)', () => {
    const md = ['끝에 `<!--` 로 감싼 뒤 실행', '``<!--`` 도 마찬가지', '## 다음 절'].join('\n');
    assert.deepEqual(headingsInComments(md), []);
  });

  it('주석 안에서는 백틱과 상관없이 첫 --> 에서 닫힌다', () => {
    const md = ['<!--', '예: `-->` 로 닫는다', '## 밖의 헤딩'].join('\n');
    assert.deepEqual(headingsInComments(md), []);
  });

  it('긴 펜스 안의 짧은 펜스는 블록을 닫지 않는다', () => {
    const md = ['````md', '```', '<!-- 예시', '```', '````', '### 헤딩'].join('\n');
    assert.deepEqual(headingsInComments(md), []);
  });
});

describe('claudePointerStatus', () => {
  it('@AGENTS.md 한 줄이면 ok', () => {
    assert.equal(claudePointerStatus('@AGENTS.md\n'), 'ok');
  });

  it('BOM이 붙어 있어도 ok', () => {
    assert.equal(claudePointerStatus('\uFEFF@AGENTS.md\n'), 'ok');
  });

  it('파일이 없으면 missing', () => {
    assert.equal(claudePointerStatus(null), 'missing');
  });

  it('규칙 본문이 들어 있으면 not-pointer', () => {
    assert.equal(claudePointerStatus('@AGENTS.md\n\n- console.log 금지'), 'not-pointer');
  });
});

describe('duplicatePlanNumbers', () => {
  it('번호가 겹치는 계획을 찾는다', () => {
    assert.deepEqual(duplicatePlanNumbers(['014-a.md', '013-b.md', '014-c.md', 'TEMPLATE.md']), [
      { number: '014', files: ['014-a.md', '014-c.md'] },
    ]);
  });

  it('겹치지 않으면 빈 배열', () => {
    assert.deepEqual(duplicatePlanNumbers(['001-a.md', '002-b.md', '.gitkeep']), []);
  });
});
