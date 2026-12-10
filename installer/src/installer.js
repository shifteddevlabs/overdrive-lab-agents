'use strict';
// Zero-dependency installer. Adds the Overdrive Lab connector and skill to the
// apps it finds: Claude Code, Codex, Cursor (connector and skill), Antigravity and
// VS Code (connector). Never overwrites or reorders
// other settings, is safe to run twice, and makes no network calls.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const config = require('./config.json');

const URL_ = config.connectorUrl;
const NAME = config.serverName;
const HOSTS = ['claude-code', 'codex', 'cursor', 'antigravity', 'vscode'];
const LABEL = { 'claude-code': 'Claude Code', codex: 'Codex', cursor: 'Cursor', antigravity: 'Antigravity', vscode: 'VS Code' };
const APP_LIST = 'Claude Code, Codex, Cursor, Antigravity or VS Code';

// VS Code keeps user-level MCP servers in mcp.json next to settings.json.
// Default profile of the stable app only (not Insiders, VSCodium or other profiles).
// appData: Windows' %APPDATA%, used only for the real home folder (not --home).
function vscodeUserDir(home, platform = process.platform, appData = null) {
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Code', 'User');
  if (platform === 'win32') return path.join(appData || path.join(home, 'AppData', 'Roaming'), 'Code', 'User');
  return path.join(home, '.config', 'Code', 'User');
}

function parseArgs(argv) {
  const o = { yes: false, dryRun: false, home: null, only: [], help: false, version: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--yes' || a === '-y') o.yes = true;
    else if (a === '--dry-run') o.dryRun = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--version' || a === '-v') o.version = true;
    else if (a === '--home' || a.startsWith('--home=')) {
      const v = a.includes('=') ? a.slice(7) : argv[++i];
      if (!v) throw new Error('--home needs a folder');
      o.home = path.resolve(v);
    } else if (a === '--only' || a.startsWith('--only=')) {
      const v = a.includes('=') ? a.slice(7) : argv[++i];
      if (!HOSTS.includes(v)) throw new Error(`--only takes one of: ${HOSTS.join(', ')}`);
      o.only.push(v);
    } else throw new Error(`Unknown option: ${a}. Try --help.`);
  }
  return o;
}

const HELP = `npx ${config.npmPackage}

Adds Overdrive Lab (${URL_}) to Claude Code, Codex, Cursor, Antigravity and
VS Code, with a short skill for the first three.
Shows what it will change, then asks y/N.

  --yes, -y        do not ask
  --dry-run        show what would change, write nothing
  --home <dir>     use this folder instead of your home folder
  --only <app>     claude-code, codex, cursor, antigravity or vscode (repeat for more)
  --help, --version
`;

const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const readText = (p) => (exists(p) ? fs.readFileSync(p, 'utf8') : null);

// Follow a symlink chain (even to a file that does not exist yet) to the real path.
function resolveTarget(p) {
  let cur = p;
  for (let hops = 0; hops <= 40; hops++) {
    let st;
    try { st = fs.lstatSync(cur); } catch (e) {
      if (e.code === 'ENOENT') return cur;
      throw e;
    }
    if (!st.isSymbolicLink()) return cur;
    // resolve a relative link against its folder's REAL path, as the OS does (the folder itself may be a link)
    cur = path.resolve(fs.realpathSync(path.dirname(cur)), fs.readlinkSync(cur));
  }
  throw new Error(`too many symlinks while resolving ${p}`);
}

function writeAtomic(p, text) {
  // Write to the real file behind a symlink (even a dangling one), keep its permissions (new files get 0600).
  const target = resolveTarget(p);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  let mode = 0o600;
  try { mode = fs.statSync(target).mode & 0o777; } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const tmp = `${target}.overdrive-${process.pid}.tmp`;
  fs.writeFileSync(tmp, text, { mode });
  fs.chmodSync(tmp, mode);
  fs.renameSync(tmp, target);
}

function skillSource(host) {
  return fs.readFileSync(path.join(__dirname, '..', 'skills', host, 'overdrive-lab', 'SKILL.md'), 'utf8');
}

function detectIndent(text) {
  const m = /^\n?\{[^\n]*\n([ \t]+)"/.exec(text) || /\n([ \t]+)"/.exec(text);
  return m ? m[1] : '  ';
}

// ---- planning: each planner returns { notes: [], actions: [] } and touches nothing.
// An action is { describe, apply() }.

function planJsonMcp({ file, label, entry, containerKey }) {
  const text = readText(file);
  let data = {};
  let indent = '  ';
  if (text !== null && text.trim() !== '') {
    try { data = JSON.parse(text); } catch (e) {
      return { skipped: `${file} is not plain JSON (${e.message}). Left untouched. Add this by hand under "${containerKey}":\n  "${NAME}": ${JSON.stringify(entry)}` };
    }
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      return { skipped: `${file} does not hold a JSON object. Left untouched.` };
    }
    indent = detectIndent(text);
  }
  const container = data[containerKey];
  if (container !== undefined && (container === null || typeof container !== 'object' || Array.isArray(container))) {
    return { skipped: `"${containerKey}" in ${file} is not an object. Left untouched.` };
  }
  if (container && Object.prototype.hasOwnProperty.call(container, NAME)) {
    return { done: `${label}: "${NAME}" is already in ${file}` };
  }
  return {
    describe: `add "${NAME}" (${URL_}) to "${containerKey}" in ${file}; your other entries stay as they are${file.endsWith('.claude.json') ? ' (quit Claude Code first: a running session can rewrite this file)' : ''}`,
    apply() {
      // read again right before writing: the app may have changed the file since we planned
      const fresh = readText(file);
      let d = {};
      if (fresh !== null && fresh.trim() !== '') d = JSON.parse(fresh);
      if (!d[containerKey]) d[containerKey] = {};
      d[containerKey][NAME] = entry;
      const nl = fresh === null || fresh.endsWith('\n') || fresh.trim() === '' ? '\n' : '';
      writeAtomic(file, JSON.stringify(d, null, indent) + nl);
    },
  };
}

// We do not parse TOML here, so we only append when it is plainly safe. Any other mention of
// our name (inline, dotted, inside [mcp_servers], even in a comment or string), mcp_servers
// written as an inline table or dotted key anywhere, or \u escapes (which could spell either
// name) means "leave it and say how to add it by hand". A needless skip is harmless; a wrong
// append makes the whole file unreadable to Codex. Returns {done}, {skipped} or null (safe).
function codexBlocker(text, file) {
  const q = `("${NAME}"|'${NAME}'|${NAME})`;
  const P = `("mcp_servers"|'mcp_servers'|mcp_servers)`;
  const hasTable = new RegExp(`^\\s*\\[\\s*${P}\\s*\\.\\s*${q}\\s*\\]`, 'm').test(text);
  if (hasTable || text.includes(URL_)) return { done: `Codex: "${NAME}" is already in ${file}` };
  const byHand = `Add this table by hand:\n  [mcp_servers.${NAME}]\n  url = "${URL_}"`;
  if (text.includes(NAME)) {
    return { skipped: `${file} already mentions "${NAME}" in another form. Left untouched. Check it points at ${URL_}.` };
  }
  if (/\\[uU][0-9A-Fa-f]{4}/.test(text)) {
    return { skipped: `${file} uses \\u escapes, so we cannot tell whether "${NAME}" is already there. Left untouched. ${byHand}` };
  }
  if (new RegExp(`^[^\\[\\n]*?${P}\\s*[=.]`, 'm').test(text)) {
    return { skipped: `${file} writes mcp_servers as an inline table or dotted keys, so a new table cannot be added safely. Left untouched. ${byHand}` };
  }
  return null;
}

function planCodexToml(file) {
  const text = readText(file);
  if (text !== null) {
    const b = codexBlocker(text, file);
    if (b) return b;
  }
  const block = `[mcp_servers.${NAME}]\nurl = "${URL_}"\n`;
  return {
    describe: `append this table to the end of ${file}; nothing above it changes:\n      [mcp_servers.${NAME}]\n      url = "${URL_}"`,
    apply() {
      // re-check right before writing: the file may have changed while the y/N prompt was open
      const fresh = readText(file) || '';
      const b = codexBlocker(fresh, file);
      if (b && b.done) return;
      if (b) throw new Error(b.skipped);
      const sep = fresh === '' ? '' : (fresh.endsWith('\n') ? '\n' : '\n\n');
      writeAtomic(file, fresh + sep + block);
    },
  };
}

function planSkill({ file, host, label }) {
  const want = skillSource(host);
  const have = readText(file);
  if (have === want) return { done: `${label}: the skill is already in ${file}` };
  if (have !== null && !/^name:\s*"?overdrive-lab"?\s*$/m.test(have)) {
    return { skipped: `${file} exists and is not the Overdrive Lab skill. Left untouched.` };
  }
  return {
    describe: `${have === null ? 'write' : 'update'} the skill at ${file}`,
    apply() { writeAtomic(file, want); },
  };
}

// Antigravity reads ~/.gemini/antigravity/mcp_config.json. On current installs that is a link to
// ~/.gemini/config/mcp_config.json; older installs keep a plain file there. Write through the app's
// own path when it exists (writeAtomic follows the link), else the current location.
function antigravityFile(home) {
  const own = path.join(home, '.gemini', 'antigravity', 'mcp_config.json');
  let present = false;
  try { fs.lstatSync(own); present = true; } catch { /* missing */ }
  return present ? own : path.join(home, '.gemini', 'config', 'mcp_config.json');
}

function detect(home, appData = null) {
  return {
    'claude-code': exists(path.join(home, '.claude')) || exists(path.join(home, '.claude.json')),
    codex: exists(path.join(home, '.codex')),
    cursor: exists(path.join(home, '.cursor')),
    // the Antigravity app and Antigravity IDE both read ~/.gemini/config/mcp_config.json
    antigravity: exists(path.join(home, '.gemini', 'antigravity')) || exists(path.join(home, '.gemini', 'config', 'mcp_config.json')),
    vscode: exists(vscodeUserDir(home, process.platform, appData)),
  };
}

function buildPlan(home, hosts, appData = null) {
  const plan = [];
  const agentsSkill = path.join(home, '.agents', 'skills', 'overdrive-lab', 'SKILL.md');
  for (const host of hosts) {
    const items = [];
    if (host === 'claude-code') {
      // Claude Code keeps user-scope servers in ~/.claude.json
      items.push(planJsonMcp({ file: path.join(home, '.claude.json'), label: 'Claude Code', containerKey: 'mcpServers', entry: { type: 'http', url: URL_ } }));
      items.push(planSkill({ file: path.join(home, '.claude', 'skills', 'overdrive-lab', 'SKILL.md'), host, label: 'Claude Code' }));
    } else if (host === 'codex') {
      items.push(planCodexToml(path.join(home, '.codex', 'config.toml')));
      items.push(planSkill({ file: agentsSkill, host, label: 'Codex' }));
    } else if (host === 'cursor') {
      items.push(planJsonMcp({ file: path.join(home, '.cursor', 'mcp.json'), label: 'Cursor', containerKey: 'mcpServers', entry: { url: URL_ } }));
      // Cursor and Codex both read ~/.agents/skills: when Codex is also being set up, write the skill once there.
      const shared = hosts.includes('codex');
      if (!shared) items.push(planSkill({ file: path.join(home, '.cursor', 'skills', 'overdrive-lab', 'SKILL.md'), host, label: 'Cursor' }));
    } else if (host === 'antigravity') {
      // Antigravity's documented key for a remote server is serverUrl; it signs in by itself.
      items.push(planJsonMcp({ file: antigravityFile(home), label: 'Antigravity', containerKey: 'mcpServers', entry: { serverUrl: URL_ } }));
    } else if (host === 'vscode') {
      // VS Code's user mcp.json keeps servers under "servers". A file with comments is left untouched with the by-hand line.
      items.push(planJsonMcp({ file: path.join(vscodeUserDir(home, process.platform, appData), 'mcp.json'), label: 'VS Code', containerKey: 'servers', entry: { type: 'http', url: URL_ } }));
    }
    plan.push({ host, items });
  }
  return plan;
}

const CLAUDE_AI_STEPS = `To use it in Claude on the web, desktop or phone (no install needed):
  1. Open Settings, then Connectors, then Add custom connector.
  2. Name: Overdrive Lab. Address: ${URL_}
  3. Choose Add, then Connect, and sign in with your email and the code Overdrive Lab sends you.
  (If you do not see Add custom connector, your plan or workspace may not allow it; in a team workspace an owner adds it.)`;

const WELCOME = `You are set up. Your agent can now work on your brand's social media through
Overdrive Lab: learn the brand's voice, write posts for each channel, schedule and
publish them, and tell you how they did. It asks you before anything goes live.

Next step: restart your agent, then ask it:
  "Connect Overdrive Lab and sign in."
Type the code Overdrive Lab emails you. In Claude Code, restart it after installing and check with /mcp.
In Antigravity, open Plugins, then MCP Servers, and choose Authenticate on overdrive-lab.
In VS Code, open Chat in Agent mode and allow overdrive-lab to start, then sign in.
You need an Overdrive Lab account first (https://overdrivelab.com).`;

function ask(io, question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: io.stdin, output: io.stdout });
    rl.question(question, (a) => { resolve(a); rl.close(); });
    rl.on('close', () => resolve(''));
  });
}

async function main(argv, io) {
  const out = (s) => io.stdout.write(s + '\n');
  const o = parseArgs(argv);
  if (o.help) { out(HELP); return 0; }
  if (o.version) { out(require('../package.json').version); return 0; }

  const home = o.home || os.homedir();
  const appData = o.home ? null : (process.env.APPDATA || null);
  const found = detect(home, appData);
  let hosts = HOSTS.filter((h) => found[h]);
  if (o.only.length) hosts = HOSTS.filter((h) => o.only.includes(h));

  out(`Overdrive Lab: ${URL_}\n`);
  if (hosts.length === 0) {
    out('No ' + APP_LIST + ' settings found in ' + home + '.');
    out('Nothing was changed. Install one of them and run this again, or set it up by hand: https://github.com/' + config.githubRepo + '\n');
    out(CLAUDE_AI_STEPS);
    return 0;
  }
  out('Found: ' + hosts.map((h) => LABEL[h]).join(', ') + (o.dryRun ? '   (dry run: nothing will be written)' : '') + '\n');

  const plan = buildPlan(home, hosts, appData);
  const todo = [];
  let skippedAny = false;
  for (const { host, items } of plan) {
    out(`${LABEL[host]}:`);
    for (const it of items) {
      if (it.done) out('  already done: ' + it.done.replace(/^[^:]+: /, ''));
      else if (it.skipped) { out('  skipped: ' + it.skipped); skippedAny = true; }
      else { out('  will ' + it.describe); todo.push(it); }
    }
  }
  out('');

  if (todo.length === 0) {
    out(skippedAny ? 'Nothing could be changed (see above).' : 'Nothing to do: everything is already set up.');
    out('\n' + CLAUDE_AI_STEPS);
    if (!skippedAny) out('\n' + WELCOME);
    return skippedAny ? 1 : 0;
  }
  if (o.dryRun) {
    out('Dry run: nothing was written.\n');
    out(CLAUDE_AI_STEPS);
    return 0;
  }
  if (!o.yes) {
    if (!io.stdin.isTTY) {
      out('This is not an interactive terminal, so nothing was changed. Run again with --yes to go ahead.');
      return 1;
    }
    const a = (await ask(io, 'Go ahead? [y/N] ')).trim().toLowerCase();
    if (a !== 'y' && a !== 'yes') { out('Nothing was changed.'); return 0; }
  }
  let okCount = 0;
  let failed = 0;
  for (const it of todo) {
    try { it.apply(); okCount++; } catch (e) {
      failed++;
      out(`could not ${it.describe.split('\n')[0].replace(/;.*$/, '')}: ${/Left untouched\./.test(e.message) ? e.message : `${e.message}. Left untouched.`}`);
    }
  }
  out(`Done: ${okCount} change${okCount === 1 ? '' : 's'} made${failed ? `, ${failed} failed` : ''}.\n`);
  out(CLAUDE_AI_STEPS + '\n');
  if (okCount > 0) out(failed ? 'Some steps failed (see above). Fix those, then run this again.\n' : WELCOME);
  return skippedAny || failed ? 1 : 0;
}

module.exports = { main, parseArgs, buildPlan, detect, vscodeUserDir };
