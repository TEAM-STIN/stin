import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { touchedExistingMigrations } from './migration-rules.mjs';

const M = 'apps/api/prisma/migrations';

describe('touchedExistingMigrations', () => {
  it('새 마이그레이션 추가는 통과한다', () => {
    assert.deepEqual(touchedExistingMigrations(`A\t${M}/20261201_new/migration.sql`), []);
  });

  it('기존 마이그레이션 수정·삭제를 잡는다', () => {
    const diff = [`M\t${M}/20260826062013_init/migration.sql`, `D\t${M}/20260902_x/migration.sql`].join('\n');
    assert.deepEqual(
      touchedExistingMigrations(diff).map((t) => t.status),
      ['M', 'D'],
    );
  });

  it('이름 변경은 원래 경로로 잡는다', () => {
    const diff = `R100\t${M}/20260902_x/migration.sql\t${M}/20260903_x/migration.sql`;
    assert.deepEqual(touchedExistingMigrations(diff), [
      { status: 'R', path: `${M}/20260902_x/migration.sql` },
    ]);
  });

  it('migration_lock.toml과 다른 디렉터리는 무시한다', () => {
    const diff = [`M\t${M}/migration_lock.toml`, 'M\tapps/api/prisma/schema.prisma'].join('\n');
    assert.deepEqual(touchedExistingMigrations(diff), []);
  });
});
