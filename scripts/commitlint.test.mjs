// commitlint.config.mjs가 docs/conventions.md 규칙대로 판정하는지 확인한다.
// 설정 파일의 커스텀 규칙은 실제 commitlint를 돌려 봐야 의도대로 동작하는지 알 수 있다.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BIN = resolve(ROOT, 'node_modules/.bin/commitlint');

const lint = (message) => spawnSync(BIN, [], { cwd: ROOT, input: message, encoding: 'utf8' });
const passes = (message) => lint(message).status === 0;
/** 실패해야 하는 경우는 종료 코드만 보지 않고 어떤 규칙이 막았는지 확인한다.
 *  설정 파일이 깨져도 종료 코드는 0이 아니므로, 규칙 이름을 봐야 진짜로 그 규칙이 막은 것이다. */
const output = (message) => {
  const r = lint(message);
  assert.notEqual(r.status, 0, '통과하면 안 되는 메시지가 통과했습니다');
  return r.stdout + r.stderr;
};

describe('commitlint 설정', () => {
  it('명사형으로 끝나는 정상 메시지는 통과한다', () => {
    assert.ok(passes('docs: 진입점 규칙 정리'));
  });

  it('설명이 ~다로 끝나면 막는다', () => {
    const r = lint('docs: 진입점 규칙을 정리한다');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /명사형/);
  });

  it('72자를 넘는 사람의 커밋은 막는다', () => {
    assert.match(output(`docs: ${'가'.repeat(70)}`), /stin\/header-max-length/);
  });

  it('끝에 (#12)가 붙어도 ~다 종결을 잡는다', () => {
    assert.match(output('docs: 규칙을 정리한다 (#12)'), /stin\/subject-noun-ending/);
  });

  it('Dependabot 커밋은 길이만 예외다', () => {
    assert.ok(passes(`fix(deps): bump ${'a'.repeat(80)} from 1.0.0 to 2.0.0`));
  });

  it('Dependabot 커밋은 본문의 긴 줄도 예외다', () => {
    const body = `Bumps [foo](https://github.com/${'x'.repeat(120)}) from 1.0.0 to 2.0.0.`;
    assert.ok(passes(`fix(deps): bump foo from 1.0.0 to 2.0.0\n\n${body}`));
  });

  it('사람의 커밋은 본문 한 줄이 100자를 넘으면 막는다', () => {
    assert.match(output(`docs: 규칙 정리\n\n${'가'.repeat(101)}`), /stin\/body-max-line-length/);
  });

  it('길이 외 규칙은 그대로다 — 허용되지 않은 스코프는 막는다', () => {
    assert.match(output('fix(dep): bump foo from 1.0.0 to 2.0.0'), /scope-enum/);
  });
});
