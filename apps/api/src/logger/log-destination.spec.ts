import { existsSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  prepareLogFile,
  resolveLogFile,
  truncateIfTooLarge,
} from './log-destination';

// 경로는 path 모듈로 만들어 비교한다. 문자열로 쓰면 Windows의 `\` 구분자·드라이브 문자에서 깨진다.
// 이 파일은 apps/api/src/logger/에 있으므로 네 단계 위가 레포 루트다.
const REPO_ROOT = resolve(__dirname, '../../../..');
const DEFAULT_LOG_FILE = join(REPO_ROOT, '.logs', 'api.jsonl');

describe('resolveLogFile', () => {
  const original = process.env.LOG_FILE;
  afterEach(() => {
    if (original === undefined) delete process.env.LOG_FILE;
    else process.env.LOG_FILE = original;
  });

  it('LOG_FILE이 있으면 그 경로를 쓴다', () => {
    const custom = join(tmpdir(), 'custom.jsonl');
    process.env.LOG_FILE = custom;
    expect(resolveLogFile()).toBe(custom);
  });

  it.each(['', '   '])('LOG_FILE이 %p면 설정 안 한 것으로 본다', (raw) => {
    process.env.LOG_FILE = raw;
    expect(resolveLogFile()).toBe(DEFAULT_LOG_FILE);
  });

  it('기본값은 레포 루트의 .logs/api.jsonl이다', () => {
    delete process.env.LOG_FILE;
    // cwd가 apps/api여도 레포 루트를 찾아야 한다. 정확한 경로로 비교해야 apps/api/.logs로 잘못 잡힌 경우를 놓치지 않는다.
    expect(resolveLogFile()).toBe(DEFAULT_LOG_FILE);
  });
});

describe('prepareLogFile', () => {
  it('디렉터리가 없으면 만든다', () => {
    const dir = mkdtempSync(join(tmpdir(), 'stin-log-'));
    const path = join(dir, 'nested', 'api.jsonl');

    prepareLogFile(path);

    expect(existsSync(join(dir, 'nested'))).toBe(true);
  });

  it('기존 로그를 비운다 (세션마다 깨끗한 로그)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'stin-log-'));
    const path = join(dir, 'api.jsonl');
    writeFileSync(path, '지난 세션의 로그\n'.repeat(100));

    prepareLogFile(path);

    expect(statSync(path).size).toBe(0);
  });
});

describe('truncateIfTooLarge', () => {
  it('작은 파일은 건드리지 않는다', () => {
    const dir = mkdtempSync(join(tmpdir(), 'stin-log-'));
    const path = join(dir, 'api.jsonl');
    writeFileSync(path, 'x'.repeat(1024));

    expect(truncateIfTooLarge(path)).toBe(false);
    expect(statSync(path).size).toBe(1024);
  });

  it('없는 파일에는 아무것도 하지 않는다', () => {
    expect(truncateIfTooLarge(join(tmpdir(), '없는파일-stin.jsonl'))).toBe(
      false,
    );
  });
});
