#!/usr/bin/env node
// Installs, updates, or uninstalls the postack plugin for Antigravity,
// Claude Code, and Codex. Idempotent; never replaces or removes unmanaged paths.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = 'postack';
const GITHUB_SLUG = 'boilcy/postack';
const GITHUB_URL = 'https://github.com/boilcy/postack.git';
const MARKER = '.postack-managed.json';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = REPO;
const PLUGIN_ITEMS = [
  '.antigravity-plugin',
  '.claude-plugin',
  '.codex-plugin',
  'agents',
  'assets',
  'hooks',
  'hooks.json',
  'models.json',
  'rules',
  'skills',
  'LICENSE',
  'LICENSE-APACHE-2.0',
  'NOTICE.md',
];

const USAGE = `usage: postack [--runtime agy|claude|codex|all] [--scope project|user]
       [--target <dir>] [--home <dir>] [--copy | --link] [--local]
       [--source <dir>] [--update | --uninstall] [--dry-run]
default: --scope project (installs into the current project without touching global user config)`;

const CODEX_PROJECT_ERR = "Codex plugins only install per user (CODEX_HOME). For project-only skills run 'npx skills add boilcy/postack', or pass '--runtime codex --scope user'.";
const CODEX_SKIP_MSG = "skipping codex: Codex plugins only install globally (--scope user). For project-only skills run 'npx skills add boilcy/postack', or pass '--runtime codex --scope user'.";

function fail(msg, code = 1) { console.error(`postack: ${msg}`); process.exit(code); }

function parseArgs(argv) {
  const opts = { scope: 'project', copy: false, link: false, useLocal: false, update: false, uninstall: false, dryRun: false };
  const flags = { '--dry-run': 'dryRun', '--copy': 'copy', '--link': 'link', '--local': 'useLocal', '--update': 'update', '--uninstall': 'uninstall' };
  const valued = { '--runtime': 'runtime', '--scope': 'scope', '--target': 'target', '--home': 'home', '--source': 'source' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { console.log(USAGE); process.exit(0); }
    else if (flags[a]) opts[flags[a]] = true;
    else if (valued[a]) {
      if (i + 1 >= argv.length) fail(`${a} needs a value\n${USAGE}`, 2);
      opts[valued[a]] = argv[++i];
    } else fail(`unknown argument '${a}'\n${USAGE}`, 2);
  }
  if (opts.runtime !== undefined && !['agy', 'claude', 'codex', 'all'].includes(opts.runtime)) {
    fail(`--runtime must be agy, claude, codex, or all\n${USAGE}`, 2);
  }
  if (opts.scope === 'repo') opts.scope = 'project';
  if (!['project', 'user'].includes(opts.scope)) fail(`--scope must be project or user\n${USAGE}`, 2);
  if (opts.copy && opts.link) fail('--copy and --link cannot be used together', 2);
  if (opts.update && opts.uninstall) fail('--update and --uninstall cannot be used together', 2);
  opts.homeGiven = opts.home !== undefined;
  opts.home = path.resolve(opts.home ?? os.homedir());
  opts.target = path.resolve(opts.target ?? process.cwd());
  if (opts.source !== undefined) opts.source = path.resolve(opts.source);
  return opts;
}

function hasCommand(cmd, env = process.env) {
  for (const dir of (env.PATH ?? '').split(path.delimiter)) {
    if (!dir) continue;
    const full = path.join(dir, cmd);
    try { fs.accessSync(full, fs.constants.X_OK); if (fs.statSync(full).isFile()) return true; } catch {}
  }
  return false;
}

function isInside(child, parent) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function readVersion(pluginDir) {
  try { return JSON.parse(fs.readFileSync(path.join(pluginDir, '.claude-plugin', 'plugin.json'), 'utf8')).version ?? '0.0.0'; }
  catch { return '0.0.0'; }
}

function runCli(bin, args, env, opts, extra = {}) {
  const line = `${bin} ${args.join(' ')}`;
  if (opts.dryRun) return console.log(`would run: ${line}`);
  console.log(`running: ${line}`);
  try {
    return execFileSync(bin, args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...extra });
  } catch (e) {
    if (e.code === 'ENOENT') fail(`${bin} is not on PATH. Install the ${bin} CLI, or run by hand:\n  ${line}`);
    fail(`${line} failed with status ${e.status}`);
  }
}

function inspectAgyDest(dest) {
  let st;
  try { st = fs.lstatSync(dest); } catch (e) { if (e.code === 'ENOENT') return { kind: 'absent' }; throw e; }
  if (st.isSymbolicLink()) {
    const to = path.resolve(path.dirname(dest), fs.readlinkSync(dest));
    return to === PLUGIN ? { kind: 'ours-link', to } : { kind: 'unmanaged', reason: `is a symlink to ${to}` };
  }
  if (st.isDirectory()) {
    try {
      const marker = JSON.parse(fs.readFileSync(path.join(dest, MARKER), 'utf8'));
      if (marker?.managedBy === NAME) return { kind: 'ours-copy', marker };
    } catch {}
  }
  return { kind: 'unmanaged', reason: `exists and is not managed by ${NAME}` };
}

function writeManagedCopy(srcDir, dest, sourceLabel, replaceExisting) {
  const parent = path.dirname(dest);
  fs.mkdirSync(parent, { recursive: true });
  const stage = fs.mkdtempSync(path.join(parent, `.${NAME}-stage-`));
  const backup = replaceExisting ? path.join(parent, `.${NAME}-bak-${process.pid}-${Date.now()}`) : null;
  let movedOld = false;
  try {
    for (const item of PLUGIN_ITEMS) {
      const src = path.join(srcDir, item);
      if (fs.existsSync(src)) fs.cpSync(src, path.join(stage, item), { recursive: true });
    }
    const marker = { managedBy: NAME, source: sourceLabel, version: readVersion(srcDir) };
    fs.writeFileSync(path.join(stage, MARKER), `${JSON.stringify(marker, null, 2)}\n`);
    if (replaceExisting) { fs.renameSync(dest, backup); movedOld = true; }
    fs.renameSync(stage, dest);
    if (backup) fs.rmSync(backup, { recursive: true, force: true });
  } catch (e) {
    if (movedOld && !fs.existsSync(dest) && fs.existsSync(backup)) { try { fs.renameSync(backup, dest); } catch {} }
    fs.rmSync(stage, { recursive: true, force: true });
    throw e;
  }
}

function agy(opts, env) {
  const dest = opts.scope === 'user'
    ? path.join(opts.home, '.gemini', 'config', 'plugins', NAME)
    : path.join(opts.target, '.agents', 'plugins', NAME);
  const state = inspectAgyDest(dest);

  if (opts.uninstall) {
    if (state.kind === 'absent') return console.log(`nothing to remove: ${dest}`);
    if (state.kind === 'unmanaged') fail(`refusing to remove ${dest}: it ${state.reason}`);
    const label = state.kind === 'ours-link' ? 'symlink' : 'managed copy';
    if (opts.dryRun) return console.log(`would remove ${label} ${dest}`);
    if (state.kind === 'ours-link') fs.unlinkSync(dest);
    else fs.rmSync(dest, { recursive: true, force: true });
    return console.log(`removed ${label} ${dest}`);
  }

  if (opts.update) {
    if (state.kind === 'ours-link') return console.log(`${dest} is symlinked to ${PLUGIN}; run 'git pull' in ${REPO} to update.`);
    if (state.kind === 'unmanaged') fail(`refusing to replace ${dest}: it ${state.reason}. Move it aside and rerun.`);
    const verb = state.kind === 'ours-copy' ? 'update' : 'install';
    let tmpClone = null;
    try {
      let srcDir, sourceLabel;
      if (opts.source) {
        srcDir = opts.source;
        if (!fs.existsSync(path.join(srcDir, '.claude-plugin', 'plugin.json'))) fail(`plugin payload not found at ${opts.source}`);
        sourceLabel = opts.source;
      } else if (opts.useLocal) {
        srcDir = PLUGIN;
        sourceLabel = REPO;
      } else {
        if (opts.dryRun) {
          console.log(`would fetch latest ${NAME} from ${GITHUB_URL}`);
          return console.log(`would ${verb} managed copy ${dest}`);
        }
        tmpClone = fs.mkdtempSync(path.join(os.tmpdir(), `${NAME}-update-`));
        runCli('git', ['clone', '--depth', '1', GITHUB_URL, tmpClone], env, opts);
        srcDir = tmpClone;
        if (!fs.existsSync(path.join(srcDir, '.claude-plugin', 'plugin.json'))) fail(`plugin payload not found in cloned repo ${GITHUB_URL}`);
        sourceLabel = GITHUB_SLUG;
      }
      if (opts.dryRun) return console.log(`would ${verb} managed copy ${dest} from ${srcDir}`);
      writeManagedCopy(srcDir, dest, sourceLabel, state.kind === 'ours-copy');
      console.log(`${verb === 'update' ? 'updated' : 'installed'} managed copy ${dest} (source: ${sourceLabel})`);
    } finally {
      if (tmpClone) fs.rmSync(tmpClone, { recursive: true, force: true });
    }
    return console.log('verify: start a new Antigravity session; its first step shows the postack mandate.');
  }

  if (state.kind === 'ours-link') return console.log(`already installed: ${dest} -> ${PLUGIN}`);
  if (state.kind === 'ours-copy') return console.log(`already installed: ${dest} (rerun with --update to refresh)`);
  if (state.kind === 'unmanaged') fail(`refusing to replace ${dest}: it ${state.reason}. Move it aside and rerun.`);

  const useSymlink = opts.link || (!opts.copy && fs.existsSync(path.join(REPO, '.git')));
  if (useSymlink) {
    if (opts.dryRun) console.log(`would create symlink ${dest} -> ${PLUGIN}`);
    else { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.symlinkSync(PLUGIN, dest, 'dir'); console.log(`created symlink ${dest} -> ${PLUGIN}`); }
  } else {
    const sourceLabel = opts.useLocal ? REPO : GITHUB_SLUG;
    if (opts.dryRun) console.log(`would install managed copy ${dest} from ${PLUGIN}`);
    else { writeManagedCopy(PLUGIN, dest, sourceLabel, false); console.log(`installed managed copy ${dest} (source: ${sourceLabel})`); }
  }
  console.log('verify: start a new Antigravity session; its first step shows the postack mandate.');
}

function claudeJson(args, env, skip, extra = {}) {
  if (skip) return [];
  try {
    const parsed = JSON.parse(execFileSync('claude', [...args, '--json'], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], ...extra }));
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function claudeProjectMarketplaceDeclared(target) {
  try {
    const settings = JSON.parse(fs.readFileSync(path.join(target, '.claude', 'settings.json'), 'utf8'));
    return Boolean(settings?.extraKnownMarketplaces?.[NAME]);
  } catch { return false; }
}

function claude(opts, env) {
  const source = opts.useLocal ? REPO : GITHUB_SLUG;
  const claudeScope = opts.scope === 'project' ? 'project' : 'user';
  const cwdOpt = opts.scope === 'project' ? { cwd: opts.target } : {};
  const claudeConfigDir = env.CLAUDE_CONFIG_DIR || path.join(opts.home, '.claude');
  if (!hasCommand('claude', env)) {
    const where = claudeScope === 'project' ? ` in ${opts.target}` : '';
    const cliCmds = opts.uninstall
      ? [`claude plugin uninstall ${NAME}@${NAME} --scope ${claudeScope}`, `claude plugin marketplace remove ${NAME} --scope ${claudeScope}`]
      : opts.update
        ? [`claude plugin marketplace update ${NAME}`, `claude plugin update ${NAME}@${NAME} --scope ${claudeScope}`]
        : [`claude plugin marketplace add ${source} --scope ${claudeScope}`, `claude plugin install ${NAME}@${NAME} --scope ${claudeScope}`];
    const slashCmds = opts.uninstall
      ? [`/plugin uninstall ${NAME}@${NAME}`, `/plugin marketplace remove ${NAME}`]
      : opts.update
        ? [`/plugin marketplace update ${NAME}`, `/plugin update ${NAME}@${NAME}`]
        : [`/plugin marketplace add ${source}`, `/plugin install ${NAME}@${NAME}`];
    console.log(`claude CLI not on PATH. ${opts.dryRun ? 'Plan' : 'Run'} with the claude CLI${where}:`);
    for (const c of cliCmds) console.log(`  ${c}`);
    console.log(`Or inside a Claude Code session (select ${claudeScope} scope):`);
    for (const c of slashCmds) console.log(`  ${c}`);
    if (!opts.uninstall) console.log('verify: /po-help resolves in a new session.');
    return;
  }

  const skip = opts.dryRun && !fs.existsSync(claudeConfigDir);
  const mk = claudeJson(['plugin', 'marketplace', 'list'], env, skip, cwdOpt).find(m => m?.name === NAME);
  const mkInScope = claudeScope === 'project' ? claudeProjectMarketplaceDeclared(opts.target) : Boolean(mk);
  const installed = claudeJson(['plugin', 'list'], env, skip, cwdOpt).some(p =>
    (p?.id === `${NAME}@${NAME}` || p?.name === `${NAME}@${NAME}`)
    && p?.scope === claudeScope
    && (claudeScope !== 'project' || !p?.projectPath || path.resolve(p.projectPath) === opts.target),
  );
  const mkLoc = mk?.installLocation ?? mk?.path;
  if (mk && opts.useLocal && mkLoc && path.resolve(mkLoc) !== REPO) {
    fail(`refusing to touch Claude marketplace '${NAME}': it points at ${mkLoc}, not ${REPO}. Remove it with 'claude plugin marketplace remove ${NAME} --scope ${claudeScope}' if it is stale.`);
  }

  if (opts.uninstall) {
    if (installed || opts.dryRun) runCli('claude', ['plugin', 'uninstall', `${NAME}@${NAME}`, '--scope', claudeScope], env, opts, cwdOpt);
    else console.log(`plugin ${NAME}@${NAME} not installed (${claudeScope} scope)`);
    if (mkInScope || opts.dryRun) runCli('claude', ['plugin', 'marketplace', 'remove', NAME, '--scope', claudeScope], env, opts, cwdOpt);
    else console.log(`marketplace ${NAME} not configured (${claudeScope} scope)`);
    return;
  }
  if (opts.update) {
    runCli('claude', mkInScope ? ['plugin', 'marketplace', 'update', NAME] : ['plugin', 'marketplace', 'add', source, '--scope', claudeScope], env, opts, cwdOpt);
    runCli('claude', installed ? ['plugin', 'update', `${NAME}@${NAME}`, '--scope', claudeScope] : ['plugin', 'install', `${NAME}@${NAME}`, '--scope', claudeScope], env, opts, cwdOpt);
    return console.log('verify: /po-help resolves in a new session.');
  }
  if (mkInScope) console.log(`marketplace ${NAME} already configured (${claudeScope} scope)`);
  else runCli('claude', ['plugin', 'marketplace', 'add', source, '--scope', claudeScope], env, opts, cwdOpt);
  if (installed) console.log(`plugin ${NAME}@${NAME} already installed (${claudeScope} scope)`);
  else runCli('claude', ['plugin', 'install', `${NAME}@${NAME}`, '--scope', claudeScope], env, opts, cwdOpt);
  console.log('verify: /po-help resolves in a new session.');
}

function codexMarketplaceRoot(env) {
  try {
    const out = execFileSync('codex', ['plugin', 'marketplace', 'list'], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    for (const l of out.split('\n')) {
      const [name, ...rest] = l.trim().split(/\s+/);
      if (name === NAME) return path.resolve(rest.join(' '));
    }
  } catch {}
  return null;
}

function codexPluginInstalled(env) {
  try { return fs.readFileSync(path.join(env.CODEX_HOME, 'config.toml'), 'utf8').includes(`[plugins."${NAME}@${NAME}"]`); }
  catch { return false; }
}

function codex(opts, env) {
  if (opts.scope === 'project') fail(CODEX_PROJECT_ERR, 2);
  const source = opts.useLocal ? REPO : GITHUB_SLUG;
  const codexHome = env.CODEX_HOME || path.join(opts.home, '.codex');
  const codexEnv = { ...env, CODEX_HOME: codexHome };
  console.log(`CODEX_HOME=${codexHome}`);
  if (!opts.dryRun && !opts.uninstall) fs.mkdirSync(codexHome, { recursive: true });

  const mkRoot = codexMarketplaceRoot(codexEnv);
  if (mkRoot && ((opts.useLocal && mkRoot !== REPO) || (!opts.useLocal && !isInside(mkRoot, codexHome)))) {
    fail(`refusing to touch Codex marketplace '${NAME}': it points at ${mkRoot}. Remove it with 'codex plugin marketplace remove ${NAME}' if it is stale.`);
  }
  const installed = codexPluginInstalled(codexEnv);

  if (opts.uninstall) {
    if (installed || opts.dryRun) runCli('codex', ['plugin', 'remove', `${NAME}@${NAME}`], codexEnv, opts);
    else console.log(`plugin ${NAME}@${NAME} not installed`);
    if (mkRoot || opts.dryRun) runCli('codex', ['plugin', 'marketplace', 'remove', NAME], codexEnv, opts);
    else console.log(`marketplace ${NAME} not configured`);
    return;
  }
  if (opts.update) {
    if (!mkRoot) runCli('codex', ['plugin', 'marketplace', 'add', source], codexEnv, opts);
    else if (!opts.useLocal) runCli('codex', ['plugin', 'marketplace', 'upgrade', NAME], codexEnv, opts);
    if (installed || opts.dryRun) runCli('codex', ['plugin', 'remove', `${NAME}@${NAME}`], codexEnv, opts);
    runCli('codex', ['plugin', 'add', `${NAME}@${NAME}`], codexEnv, opts);
    return console.log('verify: codex plugin marketplace list shows postack; a new Codex session prints the postack mandate.');
  }
  if (mkRoot) console.log(`marketplace ${NAME} already configured at ${mkRoot}`);
  else runCli('codex', ['plugin', 'marketplace', 'add', source], codexEnv, opts);
  if (installed) console.log(`plugin ${NAME}@${NAME} already installed`);
  else runCli('codex', ['plugin', 'add', `${NAME}@${NAME}`], codexEnv, opts);
  console.log('verify: codex plugin marketplace list shows postack; a new Codex session prints the postack mandate.');
}

function detectRuntimes(opts, env) {
  const found = [];
  if (hasCommand('agy', env) || fs.existsSync(path.join(opts.home, '.gemini', 'config'))) found.push('agy');
  if (hasCommand('claude', env) || fs.existsSync(path.join(opts.home, '.claude'))) found.push('claude');
  if (hasCommand('codex', env)) found.push('codex');
  return found;
}

const opts = parseArgs(process.argv.slice(2));
if (!fs.existsSync(path.join(PLUGIN, '.claude-plugin', 'plugin.json'))) fail(`plugin payload not found at ${PLUGIN}`);

const baseEnv = opts.homeGiven
  ? { ...process.env, HOME: opts.home, CODEX_HOME: path.join(opts.home, '.codex'), CLAUDE_CONFIG_DIR: path.join(opts.home, '.claude') }
  : { ...process.env };
const runtimes = opts.runtime === 'all' ? ['agy', 'claude', 'codex'] : opts.runtime ? [opts.runtime] : detectRuntimes(opts, baseEnv);
if (!runtimes.length) fail('no supported runtime detected; pass --runtime agy|claude|codex', 1);

const action = opts.uninstall ? 'uninstall' : opts.update ? 'update' : 'install';
let ran = 0;
for (const runtime of runtimes) {
  if (runtime === 'codex' && opts.scope === 'project' && opts.runtime !== 'codex') {
    console.log(CODEX_SKIP_MSG);
    continue;
  }
  ran++;
  console.log(`${action} ${NAME} for ${runtime} (scope ${opts.scope})${opts.dryRun ? ' [dry run]' : ''}`);
  ({ agy, claude, codex })[runtime](opts, baseEnv);
}
if (!ran) fail('no project-scoped runtime available; pass --scope user for codex or --runtime agy|claude', 1);
