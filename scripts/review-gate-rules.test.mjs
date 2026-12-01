import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  countChangedLines,
  finalStatus,
  judge,
  parseMarker,
  parseNumstat,
  planRun,
  renderComment,
  renderMarker,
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

  it('차단 — push·재실행이면 다시 리뷰하고, 승인 이벤트로는 풀리지 않는다', () => {
    assert.deepEqual(planRun({ event: 'pull_request', marker: blocked, patchId: 'P' }), { action: 'review' });
    assert.deepEqual(planRun({ event: 'pull_request_review', marker: blocked, patchId: 'P' }), {
      action: 'reuse',
      state: 'blocked',
    });
  });

  it('리뷰 불가 — 재실행이면 다시 리뷰하고, 승인 이벤트면 승인을 확인한다', () => {
    assert.deepEqual(planRun({ event: 'pull_request', marker: failed, patchId: 'P' }), { action: 'review' });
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
    assert.match(body, /PR을 나눠 주세요/);
  });

  it('차단 지적과 참고 지적을 나눠 보여 준다', () => {
    const body = renderComment({
      state: 'blocked',
      patchId: 'P',
      model: 'opus',
      findings: [
        { severity: 'blocking', rule: 'secret', file: 'apps/api/.env.example', line: 3, message: '실제 키 커밋됨' },
        { severity: 'comment', file: 'a.ts', message: '테스트 없음' },
      ],
    });
    assert.match(body, /차단 지적[\s\S]*apps\/api\/\.env\.example:3` \[secret\][\s\S]*참고 지적[\s\S]*a\.ts/);
  });
});
