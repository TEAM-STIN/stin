import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import {
  agentContextPaths,
  countChangedLines,
  DENIED_PATHS,
  disallowedTools,
  diffFingerprint,
  finalStatus,
  judge,
  keepBlocked,
  parseMarker,
  parseNumstat,
  planRun,
  redactSecrets,
  renderComment,
  renderMarker,
  selectEffort,
  selectModel,
  staticReason,
  validApprovers,
} from './review-gate-rules.mjs';

describe('줄 수와 모델', () => {
  const numstat = [
    '10\t5\tapps/api/src/a.ts',
    '900\t300\tpnpm-lock.yaml',
    '50\t0\tdocs/generated/db-schema.md',
    '3\t3\tapps/web/__snapshots__/x.snap',
    '1\t1\tapps/api/prisma/migrations/migration_lock.toml',
    '-\t-\tapps/web/public/logo.png',
  ].join('\n');

  it('자동 생성 파일과 바이너리를 빼고 추가+삭제를 센다', () => {
    assert.equal(countChangedLines(parseNumstat(numstat)), 15);
  });

  it('.md만 바뀌면 sonnet, 하나라도 다른 파일이 있으면 opus', () => {
    assert.equal(selectModel(parseNumstat('1\t0\tdocs/a.md\n2\t0\tAGENTS.md')), 'sonnet');
    assert.equal(selectModel(parseNumstat('1\t0\tdocs/a.md\n2\t0\tscripts/a.mjs')), 'opus');
    assert.equal(selectModel([]), 'opus');
  });

  it('effort는 sonnet이면 high, opus면 medium', () => {
    assert.equal(selectEffort('sonnet'), 'high');
    assert.equal(selectEffort('opus'), 'medium');
  });
});

describe('diffFingerprint — 같은 diff인지', () => {
  const sha = (s) => createHash('sha256').update(s).digest('hex');
  const diff = (indent, hunk = '@@ -1,2 +1,2 @@', index = 'index aaa..bbb 100644') =>
    ['diff --git a/x.yml b/x.yml', index, '--- a/x.yml', '+++ b/x.yml', hunk, ' jobs:', `+${indent}if: true`].join('\n');

  it('main 반영으로 바뀌는 blob 해시·줄 번호는 무시한다', () => {
    assert.equal(
      diffFingerprint(diff('  '), sha),
      diffFingerprint(diff('  ', '@@ -10,2 +12,2 @@ name: CI', 'index ccc..ddd 100644'), sha),
    );
  });

  it('공백만 바뀌어도 다른 diff로 본다 (YAML 들여쓰기는 의미가 있다)', () => {
    assert.notEqual(diffFingerprint(diff('  '), sha), diffFingerprint(diff('    '), sha));
  });

  it('빈 diff는 empty', () => {
    assert.equal(diffFingerprint('', sha), 'empty');
  });
});

describe('redactSecrets — 공개 코멘트에 올리기 전', () => {
  it('넘겨받은 실제 비밀값과 토큰 형태 문자열을 가린다', () => {
    const text = 'a secret-value-123 b sk-ant-oat01-abcdefghijklmn c ghp_abcdefghijklmnopqrstuvwxyz0123 d';
    const out = redactSecrets(text, ['secret-value-123', '', undefined]);
    assert.doesNotMatch(out, /secret-value-123|sk-ant-|ghp_/);
    assert.equal(out.match(/\[REDACTED\]/g).length, 3);
  });

  it('평범한 문장은 그대로 둔다', () => {
    assert.equal(redactSecrets('토큰 형태 아님 sk-ant 짧음', ['short']), '토큰 형태 아님 sk-ant 짧음');
  });
});

describe('봇 실행 환경 — 심사 기준은 PR이 바꿀 수 없다', () => {
  it('Read·Grep·Glob 모두 같은 경로를 막고, Bash는 늘 막는다', () => {
    const arg = disallowedTools().split(',');
    assert.ok(arg.includes('Bash'));
    for (const tool of ['Read', 'Grep', 'Glob']) {
      for (const p of DENIED_PATHS) assert.ok(arg.includes(`${tool}(${p}/**)`), `${tool}(${p}/**)`);
    }
  });

  it('에이전트 설정과 모든 CLAUDE.md·AGENTS.md를 되돌리고, PR이 추가한 것도 포함한다', () => {
    const base = ['AGENTS.md', 'CLAUDE.md', 'apps/web/AGENTS.md', 'apps/web/CLAUDE.md', 'docs/architecture.md'];
    const head = [...base, 'apps/new/CLAUDE.md', 'apps/new/CLAUDE.local.md', 'docs/AGENTS-guide.md'];
    assert.deepEqual(agentContextPaths(base, head), [
      '.claude',
      '.mcp.json',
      'AGENTS.md',
      'CLAUDE.md',
      'apps/new/CLAUDE.local.md',
      'apps/new/CLAUDE.md',
      'apps/web/AGENTS.md',
      'apps/web/CLAUDE.md',
    ]);
  });
});

describe('staticReason — 봇을 돌리기 전에 정해지는 리뷰 불가', () => {
  it('Dependabot PR', () => {
    assert.equal(staticReason({ author: 'dependabot[bot]', lines: 3 }), 'dependabot');
  });
  it('1,200줄 초과는 막고, 1,200줄은 통과', () => {
    assert.equal(staticReason({ author: 'kkyom', lines: 1201 }), 'too-large');
    assert.equal(staticReason({ author: 'kkyom', lines: 1200 }), null);
  });
});

describe('마커', () => {
  it('렌더한 마커를 다시 읽는다', () => {
    const m = { state: 'unreviewable', patchId: 'abc123', reason: 'bot-failed' };
    assert.deepEqual(parseMarker(`앞\n${renderMarker(m)}\n뒤`), m);
    assert.deepEqual(parseMarker(renderMarker({ state: 'pass', patchId: 'abc' })), {
      state: 'pass',
      patchId: 'abc',
      reason: null,
    });
  });
  it('마커가 없거나 상태가 모르는 값이면 null', () => {
    assert.equal(parseMarker('그냥 코멘트'), null);
    assert.equal(parseMarker('<!-- review-bot state=ok patch=abc reason= -->'), null);
    assert.equal(parseMarker(undefined), null);
  });
});

describe('planRun — 이번 실행에서 할 일', () => {
  const pass = { state: 'pass', patchId: 'P', reason: null };
  const blocked = { state: 'blocked', patchId: 'P', reason: null };
  const failed = { state: 'unreviewable', patchId: 'P', reason: 'bot-failed' };

  it('새 diff는 리뷰한다', () => {
    assert.deepEqual(planRun({ event: 'pull_request', marker: null, patchId: 'P' }), { action: 'review' });
    assert.deepEqual(planRun({ event: 'pull_request', marker: { ...pass, patchId: 'OLD' }, patchId: 'P' }), {
      action: 'review',
    });
  });

  it('통과(재사용) — 같은 patch-id가 통과했으면 봇을 돌리지 않는다', () => {
    assert.deepEqual(planRun({ event: 'pull_request', marker: pass, patchId: 'P' }), { action: 'reuse', state: 'pass' });
    assert.deepEqual(planRun({ event: 'pull_request_review', marker: pass, patchId: 'P' }), {
      action: 'reuse',
      state: 'pass',
    });
  });

  it('재실행이면 통과했던 diff도 다시 리뷰한다', () => {
    assert.deepEqual(planRun({ event: 'pull_request', rerun: true, marker: pass, patchId: 'P' }), { action: 'review' });
  });

  it('차단 — 재실행이면 다시 리뷰하고, main만 반영한 push·승인 이벤트로는 풀리지 않는다', () => {
    assert.deepEqual(planRun({ event: 'pull_request', rerun: true, marker: blocked, patchId: 'P' }), { action: 'review' });
    assert.deepEqual(planRun({ event: 'pull_request', marker: blocked, patchId: 'P' }), {
      action: 'reuse',
      state: 'blocked',
    });
    assert.deepEqual(planRun({ event: 'pull_request_review', marker: blocked, patchId: 'P' }), {
      action: 'reuse',
      state: 'blocked',
    });
  });

  it('리뷰 불가 — 재실행이면 다시 리뷰하고, 그 밖에는 봇 없이 승인만 확인한다 (한도 절약)', () => {
    assert.deepEqual(planRun({ event: 'pull_request', rerun: true, marker: failed, patchId: 'P' }), { action: 'review' });
    assert.deepEqual(planRun({ event: 'pull_request', marker: failed, patchId: 'P' }), {
      action: 'unreviewable',
      reason: 'bot-failed',
    });
    assert.deepEqual(planRun({ event: 'pull_request_review', marker: failed, patchId: 'P' }), {
      action: 'unreviewable',
      reason: 'bot-failed',
    });
  });

  it('정적 사유는 이전 판정보다 앞선다', () => {
    assert.deepEqual(planRun({ event: 'pull_request', reason: 'too-large', marker: pass, patchId: 'P' }), {
      action: 'unreviewable',
      reason: 'too-large',
    });
  });

  it('승인 이벤트인데 이 diff의 판정이 없으면 기다린다 (리뷰 실행이 기록한다)', () => {
    assert.deepEqual(planRun({ event: 'pull_request_review', marker: null, patchId: 'P' }), { action: 'wait' });
  });
});

describe('judge — 봇 결과를 판정으로', () => {
  const out = (o) => JSON.stringify(o);

  it('통과 — 차단 지적 없음', () => {
    const v = judge({
      outcome: 'success',
      structuredOutput: out({ blocking: false, summary: 's', findings: [{ severity: 'comment', file: 'a', message: 'm' }] }),
    });
    assert.equal(v.state, 'pass');
    assert.equal(v.findings.length, 1);
  });

  it('차단 — blocking 필드나 severity 중 하나라도 차단이면', () => {
    assert.equal(judge({ outcome: 'success', structuredOutput: out({ blocking: true, findings: [] }) }).state, 'blocked');
    const mismatch = out({ blocking: false, findings: [{ severity: 'blocking', file: 'a', message: 'm' }] });
    assert.equal(judge({ outcome: 'success', structuredOutput: mismatch }).state, 'blocked');
  });

  it('리뷰 불가 — 실행 실패, 건너뜀, 출력 이상', () => {
    assert.deepEqual(judge({ outcome: 'failure', structuredOutput: '' }).reason, 'bot-failed');
    assert.deepEqual(judge({ outcome: 'skipped', structuredOutput: '' }).reason, 'bot-failed');
    assert.equal(judge({ outcome: 'success', structuredOutput: '' }).reason, 'bad-output');
    assert.equal(judge({ outcome: 'success', structuredOutput: out({ findings: [] }) }).reason, 'bad-output');
  });
});

describe('keepBlocked — 차단은 재리뷰 실패로 풀리지 않는다', () => {
  const failed = { state: 'unreviewable', reason: 'bot-failed', findings: [] };
  it('같은 diff가 차단이었으면 리뷰 불가를 차단으로 유지', () => {
    assert.equal(keepBlocked(failed, { state: 'blocked', patchId: 'P' }, 'P').state, 'blocked');
  });
  it('diff가 바뀌었거나 이전이 차단이 아니면 그대로', () => {
    assert.equal(keepBlocked(failed, { state: 'blocked', patchId: 'OLD' }, 'P').state, 'unreviewable');
    assert.equal(keepBlocked(failed, { state: 'pass', patchId: 'P' }, 'P').state, 'unreviewable');
    assert.equal(keepBlocked({ state: 'pass', findings: [] }, { state: 'blocked', patchId: 'P' }, 'P').state, 'pass');
  });
});

describe('validApprovers — 리뷰 불가를 푸는 승인', () => {
  const r = (login, state, commit = 'c1') => ({ user: { login }, state, commit_id: commit });
  const base = {
    author: 'kkyom',
    writers: new Set(['kkyom', 'munyeommusang', 'UnitarySua0827']),
    patchIdOf: { c1: 'P', c0: 'OLD' },
    patchId: 'P',
  };

  it('작성자가 아닌 write 권한 팀원의 승인은 유효', () => {
    assert.deepEqual(validApprovers({ ...base, reviews: [r('munyeommusang', 'APPROVED')] }), ['munyeommusang']);
  });

  it('삭제된 계정(user null)의 리뷰는 건너뛴다', () => {
    const reviews = [{ user: null, state: 'APPROVED', commit_id: 'c1' }, r('munyeommusang', 'APPROVED')];
    assert.deepEqual(validApprovers({ ...base, reviews }), ['munyeommusang']);
  });

  it('작성자 자신의 승인은 무효', () => {
    assert.deepEqual(validApprovers({ ...base, reviews: [r('kkyom', 'APPROVED')] }), []);
  });

  it('write 권한이 없으면 무효', () => {
    assert.deepEqual(validApprovers({ ...base, reviews: [r('outsider', 'APPROVED')] }), []);
  });

  it('승인 뒤 diff가 바뀌었거나 커밋을 못 찾으면 무효', () => {
    assert.deepEqual(validApprovers({ ...base, reviews: [r('munyeommusang', 'APPROVED', 'c0')] }), []);
    assert.deepEqual(validApprovers({ ...base, reviews: [r('munyeommusang', 'APPROVED', 'gone')] }), []);
  });

  it('나중의 변경 요청·dismiss가 승인을 지우고, 코멘트는 지우지 않는다', () => {
    const reviews = [
      r('munyeommusang', 'APPROVED'),
      r('munyeommusang', 'CHANGES_REQUESTED'),
      r('UnitarySua0827', 'APPROVED'),
      r('UnitarySua0827', 'COMMENTED'),
    ];
    assert.deepEqual(validApprovers({ ...base, reviews }), ['UnitarySua0827']);
    assert.deepEqual(validApprovers({ ...base, reviews: [r('munyeommusang', 'APPROVED'), r('munyeommusang', 'DISMISSED')] }), []);
  });
});

describe('finalStatus — status 기록 값', () => {
  it('통과는 success, 차단은 승인이 있어도 failure', () => {
    assert.equal(finalStatus({ state: 'pass' }).state, 'success');
    assert.equal(finalStatus({ state: 'blocked', approvers: ['munyeommusang'] }).state, 'failure');
  });

  it('리뷰 불가는 승인이 있어야 success이고, 사람 리뷰로 대체됐다고 적는다', () => {
    assert.equal(finalStatus({ state: 'unreviewable', reason: 'bot-failed' }).state, 'failure');
    const s = finalStatus({ state: 'unreviewable', reason: 'too-large', approvers: ['munyeommusang'] });
    assert.equal(s.state, 'success');
    assert.match(s.description, /사람 리뷰로 대체됨/);
  });

  it('description은 140자를 넘지 않는다', () => {
    const s = finalStatus({ state: 'unreviewable', reason: 'x'.repeat(300) });
    assert.ok(s.description.length <= 140);
  });
});

describe('renderComment', () => {
  it('마커에는 봇 판정을 남겨, 승인으로 풀린 뒤에도 다음 실행이 승인을 다시 확인한다', () => {
    const body = renderComment({ state: 'unreviewable', reason: 'too-large', patchId: 'P', lines: 1500, approvers: ['munyeommusang'] });
    assert.deepEqual(parseMarker(body), { state: 'unreviewable', patchId: 'P', reason: 'too-large' });
    assert.match(body, /사람 리뷰로 대체됨/);
    assert.match(body, /PR 분할 필요/);
  });

  it('차단 지적과 참고 지적을 나눠 보여 준다', () => {
    const body = renderComment({
      state: 'blocked',
      patchId: 'P',
      model: 'opus',
      effort: 'medium',
      findings: [
        { severity: 'blocking', rule: 'secret', file: 'apps/api/.env.example', line: 3, message: '실제 키 커밋됨' },
        { severity: 'comment', file: 'a.ts', message: '테스트 없음' },
      ],
    });
    assert.match(body, /모델: `opus` \(effort medium\)/);
    assert.match(body, /차단 지적[\s\S]*apps\/api\/\.env\.example:3` \[secret\][\s\S]*참고 지적[\s\S]*a\.ts/);
  });
});
