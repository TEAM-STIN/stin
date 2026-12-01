#!/usr/bin/env node
// 리뷰 봇 게이트. .github/workflows/review-bot.yml이 부른다. 로컬에서 돌릴 일은 없다.
//
//   node scripts/review-gate.mjs plan     봇을 돌릴지 정하고, 돌린다면 프롬프트·인자를 출력한다
//   node scripts/review-gate.mjs finish   판정을 내리고 commit status `review-bot`과 PR 코멘트를 기록한다
//
// 판정 로직은 review-gate-rules.mjs(순수 함수, 테스트 있음)에 있고 여기는 git·GitHub API 입출력만 한다.
// 이 파일과 rules는 PR 브랜치의 것으로 돈다(pull_request 이벤트). 그래서 CODEOWNERS로 막는다.

import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import {
  BOT_LOGIN,
  STATUS_CONTEXT,
  countChangedLines,
  finalStatus,
  judge,
  parseMarker,
  parseNumstat,
  planRun,
  renderComment,
  selectModel,
  staticReason,
  validApprovers,
} from './review-gate-rules.mjs';

const env = process.env;
const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
const pr = event.pull_request;
const repo = env.GITHUB_REPOSITORY;
const base = `origin/${pr.base.ref}`;

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

/** base 브랜치에서 갈라진 뒤의 diff로 patch-id를 낸다. main을 반영(update-branch)해도 diff가 같으면 같다. */
function patchIdAt(commit) {
  const mergeBase = git('merge-base', base, commit).trim();
  const diff = git('diff', mergeBase, commit);
  if (!diff) return 'empty';
  const out = execFileSync('git', ['patch-id', '--stable'], { input: diff, encoding: 'utf8' });
  return out.split(' ')[0] || 'empty';
}

function setOutput(name, value) {
  const delim = `EOF_${randomUUID()}`;
  appendFileSync(env.GITHUB_OUTPUT, `${name}<<${delim}\n${value}\n${delim}\n`);
}

function findBotComment() {
  const lines = gh(
    'api', '--paginate', `repos/${repo}/issues/${pr.number}/comments`,
    '--jq', `.[] | select(.user.login == "${BOT_LOGIN}") | select(.body | contains("<!-- review-bot ")) | {id, body}`,
  );
  const all = lines.split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return all.at(-1) ?? null;
}

function setStatus({ state, description }) {
  gh(
    'api', '-X', 'POST', `repos/${repo}/statuses/${pr.head.sha}`,
    '-f', `state=${state}`, '-f', `context=${STATUS_CONTEXT}`, '-f', `description=${description}`,
    '-f', `target_url=${env.GITHUB_SERVER_URL}/${repo}/actions/runs/${env.GITHUB_RUN_ID}`,
  );
}

function upsertComment(body, existing) {
  if (existing) gh('api', '-X', 'PATCH', `repos/${repo}/issues/comments/${existing.id}`, '-f', `body=${body}`);
  else gh('api', '-X', 'POST', `repos/${repo}/issues/${pr.number}/comments`, '-f', `body=${body}`);
}

function plan() {
  const files = parseNumstat(git('diff', '--numstat', '--no-renames', `${base}...HEAD`));
  const lines = countChangedLines(files);
  const patchId = patchIdAt('HEAD');
  const comment = findBotComment();
  const reason = staticReason({ author: pr.user.login, lines });
  const result = planRun({ event: env.GITHUB_EVENT_NAME, reason, marker: parseMarker(comment?.body), patchId });
  const model = selectModel(files);
  const info = { ...result, patchId, lines, model };
  console.log(JSON.stringify(info));
  setOutput('plan', JSON.stringify(info));
  setOutput('action', result.action);
  if (result.action !== 'review') return;

  setStatus({ state: 'pending', description: `봇 리뷰 중 (${model})` });
  const prompt = readFileSync('.github/review-bot/prompt.md', 'utf8')
    .replaceAll('{{BASE}}', git('merge-base', base, 'HEAD').trim())
    .replaceAll('{{HEAD}}', pr.head.sha)
    .replaceAll('{{FILES}}', files.map((f) => `- ${f.path} (+${f.added} −${f.deleted})`).join('\n'));
  const schema = JSON.stringify(JSON.parse(readFileSync('.github/review-bot/schema.json', 'utf8')));
  setOutput('prompt', prompt);
  setOutput(
    'claude_args',
    [
      `--model ${model} --effort medium --max-turns 30`,
      `--json-schema '${schema}'`,
      `--allowedTools "Read,Grep,Glob,Bash(git diff:*),Bash(git log:*),Bash(git show:*)"`,
      `--disallowedTools "Edit,Write,NotebookEdit,WebFetch,WebSearch"`,
    ].join('\n'),
  );
}

/** 리뷰 불가를 풀 수 있는 승인자를 GitHub에서 모아 판정 함수에 넘긴다. */
function collectApprovers(patchId) {
  const reviews = gh('api', '--paginate', `repos/${repo}/pulls/${pr.number}/reviews`, '--jq', '.[]')
    .split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const candidates = [...new Set(reviews.filter((r) => r.state === 'APPROVED').map((r) => r.user.login))];
  const writers = new Set(
    candidates.filter((login) => {
      const perm = gh('api', `repos/${repo}/collaborators/${login}/permission`, '--jq', '.permission').trim();
      return perm === 'admin' || perm === 'write' || perm === 'maintain';
    }),
  );
  const patchIdOf = {};
  for (const r of reviews.filter((x) => x.state === 'APPROVED')) {
    if (r.commit_id in patchIdOf) continue;
    try {
      patchIdOf[r.commit_id] = patchIdAt(r.commit_id);
    } catch {
      // force-push로 사라진 커밋. 그 승인은 지금 diff에 대한 것이 아니다.
    }
  }
  return validApprovers({ reviews, author: pr.user.login, writers, patchIdOf, patchId });
}

function finish() {
  const info = JSON.parse(env.PLAN_JSON);
  if (info.action === 'wait') {
    console.log('이 diff의 봇 판정이 아직 없음 — 리뷰 실행이 끝나면 기록한다');
    return;
  }
  if (info.action === 'reuse') {
    // 코멘트(지적 목록)는 그대로 둔다. status만 현재 head 커밋에 다시 기록한다.
    const status = finalStatus({ state: info.state });
    setStatus(status);
    console.log(`이전 판정 재사용: ${info.state}`);
    if (status.state === 'failure') process.exit(1);
    return;
  }

  const verdict =
    info.action === 'review'
      ? judge({ outcome: env.BOT_OUTCOME, structuredOutput: env.STRUCTURED_OUTPUT })
      : { state: 'unreviewable', reason: info.reason, findings: [] };
  const approvers = verdict.state === 'unreviewable' ? collectApprovers(info.patchId) : [];
  const status = finalStatus({ ...verdict, approvers });
  upsertComment(
    renderComment({ ...verdict, approvers, model: info.model, patchId: info.patchId, lines: info.lines }),
    findBotComment(),
  );
  setStatus(status);
  console.log(`${verdict.state} → ${status.state}: ${status.description}`);
  if (status.state === 'failure') process.exit(1);
}

const command = process.argv[2];
if (command === 'plan') plan();
else if (command === 'finish') finish();
else {
  console.error('사용: node scripts/review-gate.mjs plan|finish');
  process.exit(2);
}
