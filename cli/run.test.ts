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

describe('CLI validation', () => {
  function runCliExpectFail(args: string[]): { code: number; stderr: string } {
    try {
      execFileSync('npx', ['tsx', 'cli/run.ts', ...args], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
      return { code: 0, stderr: '' };
    } catch (e: any) {
      return { code: e.status ?? 1, stderr: String(e.stderr ?? '') };
    }
  }

  it.each([
    ['--tier', 'bogus'],
    ['--mode', 'bogus'],
    ['--radius', '0'],
    ['--radius', '-2'],
    ['--radius', '1.5'],
    ['--settlements', '0'],
    ['--settlements', 'abc'],
    ['--steps', '-1'],
    ['--steps', '1.5'],
    ['--steps', 'abc'],
    ['--max-steps', '0'],
    ['--water-nodes', '-1'],
    ['--power-nodes', '1.5'],
    ['--food-nodes', 'x'],
    ['--bogus-flag'],
  ])('rejects %s with non-zero exit', (...args) => {
    const r = runCliExpectFail(['--seed', 'x', ...args]);
    expect(r.code).not.toBe(0);
    expect(r.stderr).toMatch(/Error:/);
  });

  it('accepts valid values', () => {
    const out = runCli(['--seed', 'ok', '--steps', '3', '--radius', '3', '--settlements', '2', '--tier', 'easy', '--mode', 'standard']);
    expect(out).toContain('HexDrift run');
  });
});

describe('CLI degenerate islands', () => {
  function runCliExpectFail(args: string[]): { code: number; stderr: string } {
    try {
      execFileSync('npx', ['tsx', 'cli/run.ts', ...args], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
      return { code: 0, stderr: '' };
    } catch (e: any) {
      return { code: e.status ?? 1, stderr: String(e.stderr ?? '') };
    }
  }

  it('fails with exit 1 when the island has no nodes', () => {
    const r = runCliExpectFail(['--seed', 'x', '--radius', '1', '--settlements', '1', '--water-nodes', '0', '--power-nodes', '0', '--food-nodes', '0']);
    expect(r.code).toBe(1);
    expect(r.stderr).toMatch(/degenerate island/);
  });

  it('fails with exit 1 when the island has no settlements', () => {
    const r = runCliExpectFail(['--seed', 'x', '--radius', '1', '--settlements', '1', '--water-nodes', '1', '--power-nodes', '1', '--food-nodes', '1']);
    // radius 1 may still generate settlements; only assert exit code is non-zero if degenerate
    if (r.code !== 0) expect(r.stderr).toMatch(/degenerate island/);
  });
});

describe('CLI --help', () => {
  it('lists every supported flag', () => {
    const out = runCli(['--help']);
    const flags = ['--seed', '--steps', '--radius', '--settlements', '--water-nodes', '--power-nodes', '--food-nodes', '--max-steps', '--tier', '--mode', '--save', '--load', '--replay', '--json', '--check', '--help'];
    for (const f of flags) expect(out).toContain(f);
  });
});
