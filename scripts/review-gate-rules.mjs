// review-gate의 판정 로직. 순수 함수만 둔다 (docs-rules.mjs·migration-rules.mjs와 같은 이유).
// 결정의 "왜": docs/architecture.md "왜 리뷰 봇이 리뷰하지 못하면 막고, 팀원 승인으로만 푸는가" (판정 상태 표는 거기서 링크한 exec-plan)
//
// 흐름: plan(리뷰를 돌릴지 정함) → [claude-code-action] → finish(판정·승인 해제·status 기록)

export const STATUS_CONTEXT = 'review-bot';
export const LINE_LIMIT = 1200;
export const BOT_LOGIN = 'github-actions[bot]';
const DEPENDABOT = 'dependabot[bot]';

/** 줄 수 계산에서 빼는 자동 생성 파일. */
const EXCLUDED = [
  (p) => p === 'pnpm-lock.yaml',
  (p) => p.endsWith('.snap'),
  (p) => p.startsWith('docs/generated/'),
  (p) => p.endsWith('migration_lock.toml'),
];

/**
 * `git diff --numstat --no-renames` 출력을 파싱한다. 바이너리 파일은 `-`라 0줄로 센다.
 * --no-renames를 쓰는 이유: 이름 변경 표기(`a => b`, `{a => b}`)를 파싱하지 않으려고.
 */
export function parseNumstat(text) {
  return text
    .split('\n')
    .filter((l) => l.trim())
    .map((line) => {
      const [added, deleted, ...rest] = line.split('\t');
      const toNum = (s) => (s === '-' ? 0 : Number(s));
      return { path: rest.join('\t'), added: toNum(added), deleted: toNum(deleted) };
    });
}

export function countChangedLines(files) {
  return files
    .filter((f) => !EXCLUDED.some((ex) => ex(f.path)))
    .reduce((sum, f) => sum + f.added + f.deleted, 0);
}

/** 문서만 바뀐 PR은 Sonnet으로 리뷰해 한도를 아낀다. */
export function isDocsOnly(files) {
  return files.length > 0 && files.every((f) => f.path.endsWith('.md'));
}

export function selectModel(files) {
  return isDocsOnly(files) ? 'sonnet' : 'opus';
}

/** Sonnet은 high, Opus는 medium. 이유: docs/architecture.md "왜 리뷰 봇이 리뷰하지 못하면 막고…"의 effort 항목. */
export function selectEffort(model) {
  return model === 'sonnet' ? 'high' : 'medium';
}

/**
 * 봇을 돌리기 전에 정해지는 "리뷰 불가" 사유. 없으면 null.
 * fork PR은 여기서 다루지 않는다 — 토큰이 읽기 전용이라 status를 쓸 수 없어 workflow가 아예 돌지 않는다.
 */
export function staticReason({ author, lines }) {
  if (author === DEPENDABOT) return 'dependabot';
  if (lines > LINE_LIMIT) return 'too-large';
  return null;
}

/**
 * 같은 diff인지 판단하는 지문. `git diff --binary` 출력에서 base 쪽 위치 정보만 지우고 sha256을 낸다.
 * - 지우는 것: `index <blob>..<blob>` 줄, hunk 헤더(줄 번호·함수 문맥). main을 반영(update-branch)하면 바뀌지만
 *   PR이 바꾼 내용은 그대로라서
 * - 남기는 것: 공백·바이너리 내용. `git patch-id`는 공백을 무시해 YAML 들여쓰기 변경을 못 잡는다
 * main이 같은 줄 근처를 고쳐 문맥 줄이 바뀌면 다른 지문이 나와 다시 리뷰한다 (안전한 쪽으로 틀린다).
 * @param sha256 문자열 → hex. 순수 함수로 두려고 주입받는다
 */
export function diffFingerprint(diff, sha256) {
  if (!diff) return 'empty';
  const normalized = diff
    .split('\n')
    .filter((l) => !l.startsWith('index '))
    .map((l) => (l.startsWith('@@ ') ? '@@' : l))
    .join('\n');
  return sha256(normalized).slice(0, 40);
}

/**
 * 공개 코멘트에 올리기 전에 비밀값을 가린다. 봇은 읽기 전용이지만 프롬프트 인젝션으로 환경의 토큰을
 * 읽어 출력할 수 있어서, 마지막 관문에서 한 번 더 막는다.
 * @param known 실제 비밀값 (workflow가 넘긴 토큰). 빈 값은 무시한다
 */
export function redactSecrets(text, known = []) {
  let out = text;
  for (const v of known) if (v && v.length >= 8) out = out.split(v).join('[REDACTED]');
  return out
    .replace(/sk-ant-[\w-]{10,}/g, '[REDACTED]')
    .replace(/\bgh[opsur]_[A-Za-z0-9]{20,}/g, '[REDACTED]')
    .replace(/\bgithub_pat_\w{20,}/g, '[REDACTED]');
}

/**
 * 봇이 읽으면 안 되는 레포 밖 경로 — 환경변수(/proc), runner 임시 폴더(자격 증명), 시스템 파일.
 * 도구마다 따로 쓰면 어긋나므로(#78 지적) 한 목록에서 Read·Grep·Glob 금지 패턴을 모두 만든다.
 */
export const DENIED_PATHS = ['//proc', '//sys', '//dev', '//etc', '//tmp', '//home/runner/work/_temp', '~/.claude'];

export function disallowedTools() {
  const always = ['Bash', 'Edit', 'Write', 'NotebookEdit', 'WebFetch', 'WebSearch'];
  return [...always, ...['Read', 'Grep', 'Glob'].flatMap((t) => DENIED_PATHS.map((p) => `${t}(${p}/**)`))].join(',');
}

const AGENT_FILE = /(^|\/)(CLAUDE|AGENTS)(\.local)?\.md$/;

/**
 * 봇 실행 전에 base 상태로 되돌릴 경로. PR은 자기를 심사하는 지침을 바꿀 수 없다.
 * - `.claude/`(hooks = 셸 명령)·`.mcp.json`: 도구 제한을 거치지 않고 명령이 실행된다
 * - `CLAUDE.md`·`AGENTS.md`: Claude Code가 지침으로 읽는다. `CLAUDE.md`는 `@AGENTS.md` import라 둘 다 필요하다.
 *   `apps/*\/AGENTS.md`는 코드 오너 대상이 아니어서 여기서 막는다
 * diff는 되돌리기 전에 만들어 두므로 변경 자체는 리뷰된다. architecture.md는 차단 기준 4번 판단에 PR 쪽이 필요해 두지 않는다.
 * @param baseFiles·headFiles `git ls-tree -r --name-only` 결과 (PR이 추가한 파일은 지워야 해서 양쪽을 본다)
 */
export function agentContextPaths(baseFiles, headFiles) {
  const docs = [...new Set([...baseFiles, ...headFiles])].filter((f) => AGENT_FILE.test(f)).sort();
  return ['.claude', '.mcp.json', ...docs];
}

// ── 마커: 봇 코멘트에 숨겨 둔 "이 patch-id에 대한 봇 판정". 재사용·승인 해제의 근거가 된다 ──

const MARKER_RE = /<!-- review-bot state=(pass|blocked|unreviewable) patch=(\w+) reason=([\w-]*) -->/;

export function renderMarker({ state, patchId, reason }) {
  return `<!-- review-bot state=${state} patch=${patchId} reason=${reason ?? ''} -->`;
}

export function parseMarker(body) {
  const m = MARKER_RE.exec(body ?? '');
  if (!m) return null;
  return { state: m[1], patchId: m[2], reason: m[3] || null };
}

/**
 * 이번 실행에서 할 일을 정한다.
 * - review: 봇을 돌린다
 * - reuse: 같은 diff의 이전 판정을 그대로 쓴다 (봇 실행 없음, 코멘트 유지)
 * - unreviewable: 봇 없이 리뷰 불가로 둔다 (승인 해제만 확인)
 * - wait: 아무것도 하지 않는다 (승인 이벤트인데 아직 이 diff의 판정이 없음 — 리뷰 실행이 끝나면 기록한다)
 *
 * 승인(pull_request_review) 이벤트에서는 봇을 다시 돌리지 않는다. 승인이 바꿀 수 있는 것은 리뷰 불가뿐이다.
 * 같은 diff는 **재실행(`rerun`)일 때만** 다시 리뷰한다 — 판정이 통과든 차단이든. main만 반영한 push로 다시 돌리면
 * 승인으로 이미 풀린 PR에도 Opus 리뷰가 돌아 한도를 쓴다. 재실행은 사람이 명시적으로 고른 것이라 한도를 써도 된다.
 */
export function planRun({ event, rerun = false, reason, marker, patchId }) {
  if (reason) return { action: 'unreviewable', reason };
  if (event === 'pull_request' && rerun) return { action: 'review' };
  const prev = marker?.patchId === patchId ? marker : null;
  if (prev?.state === 'pass') return { action: 'reuse', state: 'pass' };
  if (!prev) return event === 'pull_request_review' ? { action: 'wait' } : { action: 'review' };
  if (prev.state === 'blocked') return { action: 'reuse', state: 'blocked' };
  return { action: 'unreviewable', reason: prev.reason ?? 'bot-failed' };
}

/**
 * 봇 실행 결과를 판정으로 바꾼다. 실행 실패(인증·한도·API 장애·timeout·max-turns)와
 * 출력 이상은 모두 리뷰 불가다 — 액션이 한도 초과를 따로 알려 주지 않아 구분하지 않는다.
 * 차단은 넓게 본다: `blocking` 필드와 지적의 severity 중 하나라도 차단이면 차단.
 */
export function judge({ outcome, structuredOutput }) {
  if (outcome !== 'success') return { state: 'unreviewable', reason: 'bot-failed', findings: [] };
  let out;
  try {
    out = JSON.parse(structuredOutput);
  } catch {
    return { state: 'unreviewable', reason: 'bad-output', findings: [] };
  }
  if (typeof out?.blocking !== 'boolean' || !Array.isArray(out.findings)) {
    return { state: 'unreviewable', reason: 'bad-output', findings: [] };
  }
  const blocking = out.blocking || out.findings.some((f) => f.severity === 'blocking');
  return {
    state: blocking ? 'blocked' : 'pass',
    reason: null,
    findings: out.findings,
    summary: typeof out.summary === 'string' ? out.summary : '',
  };
}

/**
 * 같은 diff에 이미 차단 판정이 있으면, 재리뷰가 실패(리뷰 불가)해도 차단을 유지한다.
 * 그러지 않으면 "차단 → 재실행 → 봇 실패 → 승인"으로 차단이 승인에 풀린다.
 */
export function keepBlocked(verdict, prev, patchId) {
  if (verdict.state === 'unreviewable' && prev?.state === 'blocked' && prev.patchId === patchId) {
    return { state: 'blocked', reason: null, findings: [], keptFromPrevious: true };
  }
  return verdict;
}

/**
 * 리뷰 불가를 풀 수 있는 승인자. 사용자별 마지막 유효 리뷰가 APPROVED이고, 작성자가 아니고,
 * write 이상 권한이 있고, 승인한 커밋의 diff patch-id가 지금과 같아야 한다 (승인 뒤 diff가 바뀌면 무효).
 * COMMENTED는 승인 상태를 바꾸지 않는다. DISMISSED는 승인을 지운다.
 *
 * @param reviews GitHub reviews API 결과 (시간순)
 * @param writers write 이상 권한이 있는 login의 Set
 * @param patchIdOf 커밋 SHA → patch-id (계산 못 한 커밋은 없음)
 */
export function validApprovers({ reviews, author, writers, patchIdOf, patchId }) {
  const latest = new Map();
  for (const r of reviews) {
    // 삭제된 계정은 user가 null이다
    if (!r.user || r.state === 'COMMENTED' || r.state === 'PENDING') continue;
    latest.set(r.user.login, r);
  }
  return [...latest.values()]
    .filter((r) => r.state === 'APPROVED')
    .filter((r) => r.user.login !== author)
    .filter((r) => writers.has(r.user.login))
    .filter((r) => patchIdOf[r.commit_id] === patchId)
    .map((r) => r.user.login);
}

const REASON_TEXT = {
  dependabot: 'Dependabot PR은 봇이 리뷰하지 않음 (secret 없음, 공급망 위험)',
  'too-large': `변경이 ${LINE_LIMIT.toLocaleString('en-US')}줄(자동 생성 파일 제외)을 넘음`,
  'bot-failed': '봇 실행 실패 (한도 초과·토큰 오류·API 장애·timeout·max-turns 초과 중 하나)',
  'bad-output': '봇이 판정 형식에 맞지 않는 결과를 냄',
};

export function reasonText(reason) {
  return REASON_TEXT[reason] ?? reason;
}

/** commit status로 기록할 값. description은 GitHub 상한(140자) 안으로 자른다. */
export function finalStatus({ state, reason, approvers = [] }) {
  const cut = (s) => (s.length > 140 ? `${s.slice(0, 139)}…` : s);
  if (state === 'pass') return { state: 'success', description: '봇 리뷰 통과' };
  if (state === 'blocked') {
    return { state: 'failure', description: '차단 지적 있음 — 코드를 고쳐 push하거나 재실행. 승인으로 풀리지 않음' };
  }
  if (approvers.length > 0) {
    return { state: 'success', description: cut(`사람 리뷰로 대체됨 (${approvers.join(', ')}) — ${reasonText(reason)}`) };
  }
  return { state: 'failure', description: cut(`리뷰 불가 — 작성자가 아닌 팀원의 승인 필요. ${reasonText(reason)}`) };
}

/** PR에 남길 봇 코멘트. 마커에는 봇 자신의 판정만 적는다 (승인으로 풀려도 unreviewable 유지). */
export function renderComment({ state, reason, findings = [], summary = '', model, effort, patchId, lines, approvers = [] }) {
  const head = {
    pass: '### ✅ 리뷰 봇: 통과',
    blocked: '### ⛔ 리뷰 봇: 차단',
    unreviewable: approvers.length > 0 ? '### ☑️ 리뷰 봇: 사람 리뷰로 대체됨' : '### ⚠️ 리뷰 봇: 리뷰 불가',
  }[state];
  const out = [renderMarker({ state, patchId, reason }), head, ''];

  if (state === 'unreviewable') {
    out.push(`- 사유: ${reasonText(reason)}`);
    if (reason === 'too-large') {
      out.push(`- 변경 ${lines}줄. PR 분할 필요`);
      out.push('- 나눌 수 없으면 PR 본문에 이유를 적고, 승인하는 팀원이 그 이유를 보고 판단함');
    }
    if (reason === 'bot-failed') out.push('- workflow 재실행으로 다시 리뷰할 수 있음. 한도 초과라면 한도가 풀린 뒤 재실행');
    out.push(
      approvers.length > 0
        ? `- 승인: ${approvers.join(', ')} — 사람 리뷰로 대체됨`
        : '- 작성자가 아닌 팀원(write 권한)이 Approve하면 풀림. 승인 뒤 diff가 바뀌면 승인은 무효',
    );
    return out.join('\n');
  }

  if (model) out.push(`모델: \`${model}\`${effort ? ` (effort ${effort})` : ''}`, '');
  if (summary) out.push(summary, '');
  const blocking = findings.filter((f) => f.severity === 'blocking');
  const others = findings.filter((f) => f.severity !== 'blocking');
  const line = (f) => `- \`${f.file}${f.line ? `:${f.line}` : ''}\`${f.rule ? ` [${f.rule}]` : ''} — ${f.message}`;
  if (blocking.length > 0) out.push('**차단 지적** — 고쳐서 push해야 풀림. 승인으로는 풀리지 않음', ...blocking.map(line), '');
  if (others.length > 0) out.push('**참고 지적** — 머지를 막지 않음', ...others.map(line), '');
  if (findings.length === 0) out.push('지적 없음');
  return out.join('\n').trimEnd();
}
