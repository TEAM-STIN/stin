// check-migrations의 판정 로직. 순수 함수만 둔다.
// 진입 스크립트에 "직접 실행될 때만 main()" 가드를 두면 심볼릭 링크 경로에서 검사 없이
// 통과하므로, 테스트할 로직은 이 모듈로 뺀다 (docs-rules.mjs와 같은 이유).

export const MIGRATIONS_DIR = 'apps/api/prisma/migrations/';

/**
 * `git diff --name-status` 출력에서 기존 마이그레이션을 건드린 줄을 고른다.
 * 추가(A)는 새 마이그레이션이라 괜찮다. 수정(M)·삭제(D)·이름 변경(R)·복사 원본 변경은 막는다.
 * `migration_lock.toml`은 Prisma가 관리하는 파일이라 제외한다.
 */
export function touchedExistingMigrations(nameStatus) {
  const out = [];
  for (const line of nameStatus.split('\n')) {
    if (!line.trim()) continue;
    const [status, ...paths] = line.split('\t');
    if (status.startsWith('A')) continue;
    const oldPath = paths[0];
    if (!oldPath?.startsWith(MIGRATIONS_DIR)) continue;
    if (oldPath.endsWith('migration_lock.toml')) continue;
    out.push({ status: status[0], path: oldPath });
  }
  return out;
}
