#!/usr/bin/env node
// 리뷰 봇 게이트. .github/workflows/review-bot.yml이 부른다. 로컬에서 돌릴 일은 없다.
//
//   node scripts/review-gate.mjs plan     봇을 돌릴지 정하고, 돌린다면 프롬프트·인자를 출력한다
//   node scripts/review-gate.mjs finish   판정을 내리고 commit status `review-bot`과 PR 코멘트를 기록한다
//
// 판정 로직은 review-gate-rules.mjs(순수 함수, 테스트 있음)에 있고 여기는 git·GitHub API 입출력만 한다.
// 이 파일과 rules는 PR 브랜치의 것으로 돈다(pull_request 이벤트). 그래서 CODEOWNERS로 막는다.

import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import {
  BOT_LOGIN,
  STATUS_CONTEXT,
  agentContextPaths,
  countChangedLines,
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
  selectEffort,
  selectModel,
  staticReason,
  validApprovers,
} from './review-gate-rules.mjs';

const env = process.env;
const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
const pr = event.pull_request;
const repo = env.GITHUB_REPOSITORY;
const base = `origin/${pr.base.ref}`;

// core.quotePath=false: 한글 경로를 "\355\225..."처럼 따옴표로 감싸지 않게 (줄 수·.md 판정이 틀어진다)
const git = (...args) =>
  execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const sha256 = (s) => createHash('sha256').update(s).digest('hex');

/** base 브랜치에서 갈라진 뒤의 diff 지문. main을 반영(update-branch)해도 PR이 바꾼 내용이 같으면 같다. */
function patchIdAt(commit) {
  const mergeBase = git('merge-base', base, commit).trim();
  return diffFingerprint(git('diff', '--binary', mergeBase, commit), sha256);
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
  // 예전 실행을 Re-run하면 이벤트 payload(head sha)는 그때 그대로다. 옛 커밋을 리뷰하고 옛 커밋에 status를
  // 쓰게 되므로, 현재 head가 아니면 아무것도 하지 않는다. 최신 커밋의 실행을 재실행해야 한다
  const currentHead = gh('api', `repos/${repo}/pulls/${pr.number}`, '--jq', '.head.sha').trim();
  if (currentHead !== pr.head.sha) {
    console.log(`이 실행의 커밋(${pr.head.sha.slice(0, 7)})이 PR의 최신 커밋(${currentHead.slice(0, 7)})이 아님 — 건너뜀`);
    setOutput('plan', JSON.stringify({ action: 'wait' }));
    setOutput('action', 'wait');
    return;
  }
  const files = parseNumstat(git('diff', '--numstat', '--no-renames', `${base}...HEAD`));
  const lines = countChangedLines(files);
  const patchId = patchIdAt('HEAD');
  const comment = findBotComment();
  const reason = staticReason({ author: pr.user.login, lines });
  const result = planRun({
    event: env.GITHUB_EVENT_NAME,
    rerun: Number(env.GITHUB_RUN_ATTEMPT ?? 1) > 1,
    reason,
    marker: parseMarker(comment?.body),
    patchId,
  });
  const model = selectModel(files);
  const effort = selectEffort(model);
  const info = { ...result, patchId, lines, model, effort };
  console.log(JSON.stringify(info));
  setOutput('plan', JSON.stringify(info));
  setOutput('action', result.action);
  if (result.action !== 'review') return;

  setStatus({ state: 'pending', description: `봇 리뷰 중 (${model}, effort ${effort})` });
  // 봇에게 Bash를 주지 않으려고 diff를 미리 파일로 만든다 (.gitignore 대상)
  const mergeBase = git('merge-base', base, 'HEAD').trim();
  mkdirSync('.review-bot', { recursive: true });
  writeFileSync('.review-bot/pr.diff', git('diff', mergeBase, 'HEAD'));
  // PR이 바꾼 에이전트 설정(hooks)·지침(CLAUDE.md·AGENTS.md)을 base 상태로 되돌린다 (이유: agentContextPaths).
  // diff는 위에서 이미 만들었으므로 변경 자체는 리뷰된다
  const tree = (rev) => git('ls-tree', '-r', '--name-only', rev).split('\n').filter(Boolean);
  for (const path of agentContextPaths(tree(mergeBase), tree('HEAD'))) {
    rmSync(path, { recursive: true, force: true });
    if (git('ls-tree', '--name-only', mergeBase, path).trim()) git('checkout', mergeBase, '--', path);
  }
  const prompt = readFileSync('.github/review-bot/prompt.md', 'utf8')
    .replaceAll('{{FILES}}', files.map((f) => `${f.path} (+${f.added} −${f.deleted})`).join('\n'));
  const schema = JSON.stringify(JSON.parse(readFileSync('.github/review-bot/schema.json', 'utf8')));
  setOutput('prompt', prompt);
  setOutput(
    'claude_args',
    [
      // 프로젝트 설정(.claude/)을 읽지 않는다. 위에서 base로 되돌린 것과 겹치는 방어
      `--model ${model} --effort ${effort} --max-turns 30 --setting-sources user`,
      `--json-schema '${schema}'`,
      // Bash 없음. 레포 밖(환경변수가 보이는 /proc, runner 임시 폴더 등)은 읽지 못하게 한다.
      // 그래도 새면 finish의 redactSecrets가 마지막으로 가린다
      `--allowedTools "Read,Grep,Glob"`,
      `--disallowedTools "${disallowedTools()}"`,
    ].join('\n'),
  );
}

/** 리뷰 불가를 풀 수 있는 승인자를 GitHub에서 모아 판정 함수에 넘긴다. */
function collectApprovers(patchId) {
  const reviews = gh('api', '--paginate', `repos/${repo}/pulls/${pr.number}/reviews`, '--jq', '.[]')
    .split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const approved = reviews.filter((r) => r.state === 'APPROVED' && r.user);
  const candidates = [...new Set(approved.map((r) => r.user.login))];
  const writers = new Set(
    candidates.filter((login) => {
      // 조회 실패(봇 계정, 외부인 등)는 write 아님으로 본다. 여기서 죽으면 status를 못 써서 정상 승인도 무시된다
      try {
        const perm = gh('api', `repos/${repo}/collaborators/${login}/permission`, '--jq', '.permission').trim();
        return perm === 'admin' || perm === 'write' || perm === 'maintain';
      } catch {
        return false;
      }
    }),
  );
  const patchIdOf = {};
  for (const r of approved) {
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

  // 승인 실행은 plan 이후에 리뷰 실행이 새 판정을 남겼을 수 있다(재실행과 겹칠 때). 그 판정을 덮지 않도록 다시 읽는다
  if (env.GITHUB_EVENT_NAME === 'pull_request_review' && info.action === 'unreviewable') {
    const fresh = parseMarker(findBotComment()?.body);
    if (fresh?.patchId === info.patchId && fresh.state !== 'unreviewable') {
      const status = finalStatus({ state: fresh.state });
      setStatus(status);
      console.log(`plan 이후 봇 판정이 바뀜: ${fresh.state}`);
      if (status.state === 'failure') process.exit(1);
      return;
    }
  }

  const existing = findBotComment();
  const verdict = keepBlocked(
    info.action === 'review'
      ? judge({ outcome: env.BOT_OUTCOME, structuredOutput: env.STRUCTURED_OUTPUT })
      : { state: 'unreviewable', reason: info.reason, findings: [] },
    parseMarker(existing?.body),
    info.patchId,
  );
  if (verdict.keptFromPrevious) {
    // 이전 차단 코멘트(지적 목록)를 그대로 두고 status만 기록한다
    const status = finalStatus({ state: 'blocked' });
    setStatus(status);
    console.log('재리뷰 실패 — 같은 diff의 차단 판정 유지');
    process.exit(1);
  }
  const approvers = verdict.state === 'unreviewable' ? collectApprovers(info.patchId) : [];
  const status = finalStatus({ ...verdict, approvers });
  const body = renderComment({ ...verdict, approvers, model: info.model, effort: info.effort, patchId: info.patchId, lines: info.lines });
  upsertComment(redactSecrets(body, [env.REDACT_OAUTH, env.GH_TOKEN]), existing);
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
