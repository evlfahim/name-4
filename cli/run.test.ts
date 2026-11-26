import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function runCli(args: string[]): string {
  return execFileSync('npx', ['tsx', 'cli/run.ts', ...args], { cwd: root, encoding: 'utf8' });
}

describe('CLI', () => {
  it('produces identical JSON output across runs (determinism)', () => {
    const a = runCli(['--seed', 'test-seed', '--steps', '10', '--json']);
    const b = runCli(['--seed', 'test-seed', '--steps', '10', '--json']);
    expect(a).toBe(b);
  });

  it('--check passes', () => {
    const out = runCli(['--seed', 'check-seed', '--steps', '5', '--check']);
    expect(out).toContain('Determinism check: PASS');
  });
});
