import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT_PATH = resolve(process.cwd(), 'scripts/sync_copilot_dotfiles.mjs');
const tempRoots: string[] = [];

function makeTempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'osumo-copilot-'));
  tempRoots.push(root);
  return root;
}

function writeFixtureFile(root: string, relativePath: string, content: string): void {
  const fullPath = join(root, ...relativePath.split('/'));
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, content);
}

function makeCanonicalRepo(): string {
  const repoRoot = makeTempRoot();
  writeFixtureFile(repoRoot, 'README.md', '# dotfiles repository\n');
  writeFixtureFile(repoRoot, '.copilot/copilot-instructions.md', '# Personal instructions\n');
  writeFixtureFile(repoRoot, '.copilot/skills/demo/SKILL.md', '---\nname: demo\ndescription: Demo skill\n---\n');
  writeFixtureFile(repoRoot, '.copilot/agents/reviewer.agent.md', '---\ndescription: Reviewer\n---\n');
  return repoRoot;
}

function runCli(args: string[]) {
  return spawnSync(process.execPath, [SCRIPT_PATH, ...args], {
    cwd: process.cwd(),
    encoding: 'utf8',
  });
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('sync_copilot_dotfiles CLI', () => {
  it('copies only the .copilot subtree and passes the drift check', () => {
    const source = makeCanonicalRepo();
    const target = makeTempRoot();

    const syncResult = runCli(['--source', source, '--target', target]);
    expect(syncResult.status).toBe(0);
    expect(syncResult.stdout).toContain('Synced 3 files');

    expect(readFileSync(join(target, '.copilot', 'copilot-instructions.md'), 'utf8')).toBe(
      '# Personal instructions\n',
    );
    expect(existsSync(join(target, '.copilot', 'skills', 'demo', 'SKILL.md'))).toBe(true);
    expect(existsSync(join(target, '.copilot', 'agents', 'reviewer.agent.md'))).toBe(true);
    expect(existsSync(join(target, 'README.md'))).toBe(false);

    const checkResult = runCli(['--check', '--source', source, '--target', target]);
    expect(checkResult.status).toBe(0);
    expect(checkResult.stdout).toContain('OK: 3 files match');
  });

  it('reports drift and restores the mirror on the next sync', () => {
    const source = makeCanonicalRepo();
    const target = makeTempRoot();

    const initialCheck = runCli(['--check', '--source', source, '--target', target]);
    expect(initialCheck.status).toBe(1);
    expect(initialCheck.stderr).toContain('missing: copilot-instructions.md');

    expect(runCli(['--source', source, '--target', target]).status).toBe(0);
    writeFixtureFile(target, '.copilot/copilot-instructions.md', '# Modified locally\n');
    writeFixtureFile(target, '.copilot/skills/extra.md', 'extra\n');
    rmSync(join(target, '.copilot', 'agents', 'reviewer.agent.md'));

    const driftCheck = runCli(['--check', '--source', source, '--target', target]);
    expect(driftCheck.status).toBe(1);
    expect(driftCheck.stderr).toContain('missing: agents/reviewer.agent.md');
    expect(driftCheck.stderr).toContain('extra: skills/extra.md');
    expect(driftCheck.stderr).toContain('different: copilot-instructions.md');

    const resync = runCli(['--source', source, '--target', target]);
    expect(resync.status).toBe(0);
    expect(resync.stdout).toContain('Synced 3 files');
    expect(readFileSync(join(target, '.copilot', 'copilot-instructions.md'), 'utf8')).toBe(
      '# Personal instructions\n',
    );
    expect(existsSync(join(target, '.copilot', 'skills', 'extra.md'))).toBe(false);
    expect(runCli(['--check', '--source', source, '--target', target]).status).toBe(0);
  });

  it('rejects unsupported top-level files and sensitive paths without touching the target', () => {
    const target = makeTempRoot();
    writeFixtureFile(target, '.copilot/copilot-instructions.md', '# Existing mirror\n');

    const unsupportedSource = makeTempRoot();
    writeFixtureFile(unsupportedSource, '.copilot/copilot-instructions.md', '# New instructions\n');
    writeFixtureFile(unsupportedSource, '.copilot/settings.json', '{}\n');
    const unsupportedResult = runCli(['--source', unsupportedSource, '--target', target]);
    expect(unsupportedResult.status).toBe(2);
    expect(unsupportedResult.stderr).toContain('Unsupported path in .copilot: settings.json');
    expect(readFileSync(join(target, '.copilot', 'copilot-instructions.md'), 'utf8')).toBe(
      '# Existing mirror\n',
    );

    const sensitiveSource = makeTempRoot();
    writeFixtureFile(sensitiveSource, '.copilot/copilot-instructions.md', '# New instructions\n');
    writeFixtureFile(sensitiveSource, '.copilot/skills/demo/.env', 'TOKEN=secret\n');
    const sensitiveResult = runCli(['--source', sensitiveSource, '--target', target]);
    expect(sensitiveResult.status).toBe(2);
    expect(sensitiveResult.stderr).toContain('Blocked file or directory in .copilot: skills/demo/.env');
    expect(readFileSync(join(target, '.copilot', 'copilot-instructions.md'), 'utf8')).toBe(
      '# Existing mirror\n',
    );
  });

  it('finds the nested .copilot directory when the clone root is named .copilot', () => {
    const parent = makeTempRoot();
    const source = join(parent, '.copilot');
    const target = makeTempRoot();
    writeFixtureFile(source, 'README.md', '# Canonical repo root\n');
    writeFixtureFile(source, '.copilot/copilot-instructions.md', '# Nested instructions\n');
    writeFixtureFile(source, '.copilot/skills/demo/SKILL.md', 'skill\n');

    const syncResult = runCli(['--source', source, '--target', target]);
    expect(syncResult.status).toBe(0);
    expect(readFileSync(join(target, '.copilot', 'copilot-instructions.md'), 'utf8')).toBe(
      '# Nested instructions\n',
    );
    expect(existsSync(join(target, '.copilot', 'README.md'))).toBe(false);
  });
});
