#!/usr/bin/env node
// exec-plan 파일을 다음 번호로 만든다.
//
// 왜: 번호 계산·템플릿 복사·머리말 채우기는 판단이 필요 없는 일이다. 매번 손이나 에이전트가 하면
// 번호를 건너뛰거나 머리말을 빠뜨린다. 스크립트라서 Claude·Codex·Cursor·사람 모두 같은 결과를 얻는다.
//
// 사용: pnpm new-plan <슬러그> ["제목"]
//   예: pnpm new-plan onboarding-screen "온보딩 화면 구현"

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fillTemplate, isValidSlug, localDate, nextPlanNumber, planBranch } from './plan-rules.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PLANS = join(ROOT, 'docs/exec-plans');

const [slug, title] = process.argv.slice(2);
if (!isValidSlug(slug)) {
  console.error('✗ 슬러그가 필요합니다. 소문자 영문·숫자·하이픈만 씁니다.');
  console.error('  → pnpm new-plan onboarding-screen "온보딩 화면 구현"');
  process.exit(1);
}

const files = ['active', 'completed'].flatMap((d) =>
  existsSync(join(PLANS, d)) ? readdirSync(join(PLANS, d)) : [],
);
const number = nextPlanNumber(files);
const target = join(PLANS, 'active', `${number}-${slug}.md`);

const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
const date = localDate();

writeFileSync(
  target,
  fillTemplate(readFileSync(join(PLANS, 'TEMPLATE.md'), 'utf8'), {
    title: title ?? slug,
    branch: planBranch(branch, slug),
    date,
  }),
);

console.log(`✓ ${relative(ROOT, target)}`);
if (branch === 'main' || branch === 'HEAD') {
  console.log(`  ! 지금 ${branch === 'HEAD' ? 'detached HEAD' : 'main'}입니다. 커밋 전에 브랜치를 만드세요: git switch -c feat/${slug}`);
}
console.log('  → 목표·변경할 파일·하위 작업을 채우세요. 기준은 docs/workflow.md §1');
console.log('  → 다른 브랜치가 같은 번호를 먼저 머지했다면 번호를 올리세요. check-docs가 중복을 잡습니다');
