#!/usr/bin/env node
// 이미 main에 있는 마이그레이션을 고치거나 지웠는지 검사한다.
//
// 왜: 적용된 마이그레이션을 고치면 이미 그 파일로 만든 DB(다른 worktree, 배포 서버)와
// 체크섬이 어긋나 `prisma migrate`가 실패하거나 스키마가 갈라진다 (apps/api/AGENTS.md "스키마 변경").
// 새 마이그레이션 디렉터리를 추가하는 것, 같은 PR에서 새로 만든 마이그레이션을 고치는 것은 괜찮다.
//
// 사용: node scripts/check-migrations.mjs [기준 커밋]   (기본값 origin/main)
// `pnpm verify`는 인자 없이 부르므로 로컬·CI 모두 origin/main과 비교한다. CI는 전체 히스토리를 받는다.
// 커밋된 변경과 아직 커밋하지 않은 변경(작업 트리·스테이지)을 모두 본다.

import { execFileSync } from 'node:child_process';
import { MIGRATIONS_DIR, touchedExistingMigrations } from './migration-rules.mjs';

function main() {
  const base = process.argv[2] ?? 'origin/main';
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `${base}^{commit}`], { stdio: 'ignore' });
  } catch {
    // 로컬에 원격 브랜치가 없을 수 있다 (fetch 전 등). CI에서는 반드시 있어야 하므로 실패시킨다.
    const msg = `기준 커밋 ${base}를 찾을 수 없습니다. \`git fetch origin\` 후 다시 실행하세요.`;
    if (process.env.CI) {
      console.error(`✗ ${msg}`);
      process.exit(1);
    }
    console.warn(`! 마이그레이션 검사 건너뜀 — ${msg}`);
    return;
  }
  const diff = execFileSync(
    'git',
    ['diff', '--name-status', '-M', `${base}...HEAD`, '--', MIGRATIONS_DIR],
    { encoding: 'utf8' },
  );
  // 아직 커밋하지 않은 변경. 기준 커밋에 이미 있던 파일만 따진다 — 이 브랜치에서 새로 만든
  // 마이그레이션은 적용 전이라 고쳐도 된다.
  const local = execFileSync('git', ['diff', '--name-status', '-M', 'HEAD', '--', MIGRATIONS_DIR], {
    encoding: 'utf8',
  });
  const existsInBase = (path) => {
    try {
      execFileSync('git', ['cat-file', '-e', `${base}:${path}`], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  };
  const seen = new Set();
  const touched = [
    ...touchedExistingMigrations(diff),
    ...touchedExistingMigrations(local).filter((t) => existsInBase(t.path)),
  ].filter((t) => !seen.has(t.path) && seen.add(t.path));
  if (touched.length === 0) {
    console.log('✓ 기존 마이그레이션 변경 없음');
    return;
  }
  const label = { M: '수정', D: '삭제', R: '이름 변경', C: '복사', T: '형식 변경' };
  console.error(`\n✗ 이미 main에 있는 마이그레이션을 건드렸습니다 — ${touched.length}건\n`);
  for (const t of touched) console.error(`  ✗ ${label[t.status] ?? t.status}: ${t.path}`);
  console.error(
    '\n  → 이 파일들을 되돌리세요 (git checkout ' + base + ' -- <파일>).\n' +
      '     되돌려야 하는 변경이면 새 마이그레이션을 만드세요:\n' +
      '     pnpm --filter api exec prisma migrate dev --name <설명>\n' +
      '     근거: apps/api/AGENTS.md "스키마 변경"\n',
  );
  process.exit(1);
}

main();
