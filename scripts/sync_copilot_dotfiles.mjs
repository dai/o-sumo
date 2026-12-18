#!/usr/bin/env node
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const DEFAULT_TARGET_ROOT = resolve(dirname(SCRIPT_PATH), '..');
const ALLOWED_TOP_LEVEL_DIRS = new Set(['skills', 'agents']);
const ALLOWED_TOP_LEVEL_FILES = new Set(['copilot-instructions.md']);
const BLOCKED_NAMES = new Set([
  '.git',
  'node_modules',
  '.env',
  '.dev.vars',
  'settings.json',
  'credentials',
  '.ds_store',
  'thumbs.db',
  'logs',
  'sessions',
  'history',
]);
const BLOCKED_PREFIXES = ['.env.', '.dev.vars.', 'credentials.'];
const BLOCKED_EXTENSIONS = ['.pem', '.key', '.p12', '.pfx', '.log'];

class UsageError extends Error {}

function toPosix(path) {
  return path.split(sep).join('/');
}

function isBlockedName(name) {
  const lower = name.toLowerCase();
  if (BLOCKED_NAMES.has(lower)) return true;
  if (BLOCKED_PREFIXES.some((prefix) => lower.startsWith(prefix))) return true;
  return BLOCKED_EXTENSIONS.some((extension) => lower.endsWith(extension));
}

function validateRelativePath(relativePath, isDirectory) {
  const parts = relativePath.split('/');
  const topLevel = parts[0];

  if (parts.length === 1) {
    const allowed = isDirectory
      ? ALLOWED_TOP_LEVEL_DIRS.has(topLevel)
      : ALLOWED_TOP_LEVEL_FILES.has(topLevel);
    if (!allowed) {
      throw new Error(`Unsupported path in .copilot: ${relativePath}`);
    }
  } else if (!ALLOWED_TOP_LEVEL_DIRS.has(topLevel)) {
    throw new Error(`Unsupported path in .copilot: ${relativePath}`);
  }

  for (const part of parts) {
    if (isBlockedName(part)) {
      throw new Error(`Blocked file or directory in .copilot: ${relativePath}`);
    }
  }
}

function isDirectory(path) {
  try {
    const stat = lstatSync(path);
    return stat.isDirectory() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

function collectTargetEntries(root) {
  const entries = new Map();
  if (!existsSync(root)) return entries;

  const walk = (directory) => {
    const children = readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const child of children) {
      const fullPath = join(directory, child.name);
      const relativePath = toPosix(relative(root, fullPath));
      const stat = lstatSync(fullPath);

      if (stat.isSymbolicLink()) {
        entries.set(relativePath, 'symlink');
      } else if (stat.isDirectory()) {
        walk(fullPath);
      } else if (stat.isFile()) {
        entries.set(relativePath, 'file');
      } else {
        entries.set(relativePath, 'other');
      }
    }
  };

  const rootStat = lstatSync(root);
  if (rootStat.isDirectory() && !rootStat.isSymbolicLink()) {
    walk(root);
  }
  return entries;
}

export function validateDotfilesTree(dotfilesDir) {
  if (!existsSync(dotfilesDir)) {
    throw new Error(`Missing .copilot directory: ${dotfilesDir}`);
  }

  const rootStat = lstatSync(dotfilesDir);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error(`.copilot must be a regular directory: ${dotfilesDir}`);
  }

  const files = [];
  const walk = (directory) => {
    const children = readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const child of children) {
      const fullPath = join(directory, child.name);
      const relativePath = toPosix(relative(dotfilesDir, fullPath));
      const stat = lstatSync(fullPath);

      if (stat.isSymbolicLink()) {
        throw new Error(`Symbolic links are not allowed in .copilot: ${relativePath}`);
      }
      if (!stat.isDirectory() && !stat.isFile()) {
        throw new Error(`Unsupported entry in .copilot: ${relativePath}`);
      }

      validateRelativePath(relativePath, stat.isDirectory());
      if (stat.isDirectory()) {
        walk(fullPath);
      } else {
        files.push(relativePath);
      }
    }
  };

  walk(dotfilesDir);
  return files.sort();
}

export function compareDotfilesTrees(sourceDir, targetDir) {
  const sourceFiles = validateDotfilesTree(sourceDir);
  const sourceSet = new Set(sourceFiles);
  const targetEntries = collectTargetEntries(targetDir);
  const missing = [];
  const extra = [];
  const different = [];

  for (const relativePath of sourceFiles) {
    const targetType = targetEntries.get(relativePath);
    if (!targetType) {
      missing.push(relativePath);
      continue;
    }
    if (targetType !== 'file') {
      different.push(relativePath);
      continue;
    }

    const sourceContent = readFileSync(join(sourceDir, ...relativePath.split('/')));
    const targetContent = readFileSync(join(targetDir, ...relativePath.split('/')));
    if (!sourceContent.equals(targetContent)) {
      different.push(relativePath);
    }
  }

  for (const relativePath of targetEntries.keys()) {
    if (!sourceSet.has(relativePath)) {
      extra.push(relativePath);
    }
  }

  return {
    missing: missing.sort(),
    extra: extra.sort(),
    different: different.sort(),
  };
}

function hasDrift(drift) {
  return drift.missing.length > 0 || drift.extra.length > 0 || drift.different.length > 0;
}

export function syncDotfiles({ sourceDir, targetDir }) {
  const files = validateDotfilesTree(sourceDir);
  const drift = compareDotfilesTrees(sourceDir, targetDir);
  if (!hasDrift(drift)) {
    return { changed: false, files, drift };
  }

  if (existsSync(targetDir)) {
    rmSync(targetDir, { recursive: true, force: true });
  }
  mkdirSync(dirname(targetDir), { recursive: true });
  cpSync(sourceDir, targetDir, {
    recursive: true,
    dereference: false,
    errorOnExist: true,
    force: false,
  });

  const remainingDrift = compareDotfilesTrees(sourceDir, targetDir);
  if (hasDrift(remainingDrift)) {
    throw new Error('Verification failed after syncing .copilot.');
  }

  return { changed: true, files, drift };
}

export function resolveSourceDotfilesDir(input) {
  const resolved = resolve(input);
  const nested = join(resolved, '.copilot');

  // The canonical repository is named .copilot, so its clone root also has
  // that basename. Prefer the nested .copilot directory inside the repo root.
  if (isDirectory(nested)) {
    return nested;
  }
  if (isDirectory(resolved) && basename(resolved) === '.copilot') {
    return resolved;
  }
  throw new Error(
    `Cannot find a .copilot directory under ${resolved}. Pass the clone path of dai/.copilot with --source.`,
  );
}

function parseArgs(argv) {
  const options = {
    sourceInput: process.env.COPILOT_DOTFILES_DIR,
    targetRoot: DEFAULT_TARGET_ROOT,
    check: false,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--check') {
      options.check = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--source') {
      const value = argv[index + 1];
      if (!value) throw new UsageError('Missing value for --source.');
      options.sourceInput = value;
      index += 1;
    } else if (arg.startsWith('--source=')) {
      const value = arg.slice('--source='.length);
      if (!value) throw new UsageError('Missing value for --source.');
      options.sourceInput = value;
    } else if (arg === '--target') {
      const value = argv[index + 1];
      if (!value) throw new UsageError('Missing value for --target.');
      options.targetRoot = value;
      index += 1;
    } else if (arg.startsWith('--target=')) {
      const value = arg.slice('--target='.length);
      if (!value) throw new UsageError('Missing value for --target.');
      options.targetRoot = value;
    } else {
      throw new UsageError(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

function printUsage() {
  console.log(`Usage:
  node scripts/sync_copilot_dotfiles.mjs --source <dai/.copilot clone> [--target <repo root>]
  node scripts/sync_copilot_dotfiles.mjs --check --source <dai/.copilot clone> [--target <repo root>]

Options:
  --source <path>   Clone of dai/.copilot (or COPILOT_DOTFILES_DIR)
  --target <path>   Repository root containing .copilot (default: this repository)
  --check           Compare without writing; exit 1 when drift is detected
  --help            Show this help`);
}

function formatDrift(drift) {
  const lines = [`Drift detected for .copilot (${drift.missing.length + drift.extra.length + drift.different.length} entries):`];
  for (const path of drift.missing) lines.push(`  missing: ${path}`);
  for (const path of drift.extra) lines.push(`  extra: ${path}`);
  for (const path of drift.different) lines.push(`  different: ${path}`);
  return lines.join('\n');
}

export function main(argv) {
  try {
    const options = parseArgs(argv);
    if (options.help) {
      printUsage();
      return 0;
    }
    if (!options.sourceInput) {
      throw new UsageError('Missing --source (or COPILOT_DOTFILES_DIR).');
    }

    const sourceDir = resolveSourceDotfilesDir(options.sourceInput);
    const targetRoot = resolve(options.targetRoot);
    const targetDir = join(targetRoot, '.copilot');
    if (resolve(sourceDir) === resolve(targetDir)) {
      throw new UsageError('Source and target .copilot directories must be different.');
    }

    if (options.check) {
      const files = validateDotfilesTree(sourceDir);
      const drift = compareDotfilesTrees(sourceDir, targetDir);
      if (hasDrift(drift)) {
        console.error(formatDrift(drift));
        return 1;
      }
      console.log(`OK: ${files.length} files match ${targetDir}`);
      return 0;
    }

    const result = syncDotfiles({ sourceDir, targetDir });
    if (result.changed) {
      console.log(`Synced ${result.files.length} files to ${targetDir}`);
    } else {
      console.log(`Already in sync: ${result.files.length} files in ${targetDir}`);
    }
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    if (error instanceof UsageError) {
      console.error('Run with --help for usage.');
    }
    return 2;
  }
}

function isDirectRun() {
  if (!process.argv[1]) return false;
  try {
    return resolve(process.argv[1]) === SCRIPT_PATH;
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  process.exitCode = main(process.argv.slice(2));
}
