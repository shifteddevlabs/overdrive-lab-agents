'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PassThrough } = require('node:stream');
const { main, vscodeUserDir } = require('../src/installer');
const config = require('../src/config.json');

function tmpHome(dirs = ['.claude', '.codex', '.cursor']) {
  const h = fs.mkdtempSync(path.join(os.tmpdir(), 'odl-kit-'));
  for (const d of dirs) fs.mkdirSync(path.join(h, d), { recursive: true });
  return h;
}
async function run(args, stdinText) {
  const stdin = new PassThrough();
  stdin.isTTY = stdinText !== undefined;
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  let text = '';
  stdout.on('data', (d) => { text += d; });
  const pending = main(args, { stdin, stdout, stderr });
  if (stdinText !== undefined) setTimeout(() => stdin.end(stdinText), 20); // typed after the prompt shows
  const code = await pending;
  return { code, text };
}
function snapshot(dir) {
  const out = {};
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else out[path.relative(dir, p)] = fs.readFileSync(p, 'utf8');
    }
  })(dir);
  return out;
}
const read = (h, ...p) => fs.readFileSync(path.join(h, ...p), 'utf8');

test('fresh install adds the entry and the skill for each app', async () => {
  const h = tmpHome();
  const { code, text } = await run(['--home', h, '--yes']);
  assert.equal(code, 0);
  assert.deepEqual(JSON.parse(read(h, '.claude.json')).mcpServers['overdrive-lab'], { type: 'http', url: config.connectorUrl });
  assert.deepEqual(JSON.parse(read(h, '.cursor', 'mcp.json')).mcpServers['overdrive-lab'], { url: config.connectorUrl });
  assert.match(read(h, '.codex', 'config.toml'), /\[mcp_servers\.overdrive-lab\]\nurl = "https:\/\/mcp\.overdrivelab\.com\/mcp"\n/);
  assert.match(read(h, '.claude', 'skills', 'overdrive-lab', 'SKILL.md'), /^---\nname: overdrive-lab/);
  // Codex and Cursor share one copy under ~/.agents/skills
  assert.ok(fs.existsSync(path.join(h, '.agents', 'skills', 'overdrive-lab', 'SKILL.md')));
  assert.ok(!fs.existsSync(path.join(h, '.cursor', 'skills')));
  assert.match(text, /Add custom connector/);
  assert.match(text, /Connect Overdrive Lab and sign in/);
});

test('cursor alone gets its own skill folder', async () => {
  const h = tmpHome(['.cursor']);
  await run(['--home', h, '--yes']);
  assert.ok(fs.existsSync(path.join(h, '.cursor', 'skills', 'overdrive-lab', 'SKILL.md')));
  assert.ok(!fs.existsSync(path.join(h, '.codex')));
  assert.ok(!fs.existsSync(path.join(h, '.claude.json')));
});

test('existing other servers and settings are preserved, in order, with their formatting', async () => {
  const h = tmpHome();
  const cursor = '{\n    "mcpServers": {\n        "zeta": { "url": "https://z.example/mcp" },\n        "alpha": { "command": "x" }\n    },\n    "other": [1, 2]\n}\n';
  fs.writeFileSync(path.join(h, '.cursor', 'mcp.json'), cursor);
  const claude = { numStartups: 7, mcpServers: { beta: { type: 'http', url: 'https://b.example/mcp' } }, projects: { '/x': { a: 1 } } };
  fs.writeFileSync(path.join(h, '.claude.json'), JSON.stringify(claude, null, 2) + '\n');
  const toml = '# my settings\nmodel = "gpt-x"\n\n[mcp_servers.other]\nurl = "https://o.example/mcp"\n';
  fs.writeFileSync(path.join(h, '.codex', 'config.toml'), toml);

  await run(['--home', h, '--yes']);

  const c = JSON.parse(read(h, '.cursor', 'mcp.json'));
  assert.deepEqual(Object.keys(c.mcpServers), ['zeta', 'alpha', 'overdrive-lab']);
  assert.deepEqual(c.other, [1, 2]);
  assert.ok(read(h, '.cursor', 'mcp.json').includes('\n        "zeta"'), 'keeps the 4-space indent');
  const cl = JSON.parse(read(h, '.claude.json'));
  assert.equal(cl.numStartups, 7);
  assert.deepEqual(Object.keys(cl.mcpServers), ['beta', 'overdrive-lab']);
  assert.deepEqual(cl.projects, claude.projects);
  assert.ok(read(h, '.codex', 'config.toml').startsWith(toml), 'existing TOML is untouched, ours is appended');
});

test('a second run is a no-op', async () => {
  const h = tmpHome();
  await run(['--home', h, '--yes']);
  const before = snapshot(h);
  const { code, text } = await run(['--home', h, '--yes']);
  assert.equal(code, 0);
  assert.deepEqual(snapshot(h), before);
  assert.match(text, /Nothing to do/);
});

test('--dry-run writes nothing', async () => {
  const h = tmpHome();
  const before = snapshot(h);
  const { code, text } = await run(['--home', h, '--dry-run']);
  assert.equal(code, 0);
  assert.deepEqual(snapshot(h), before);
  assert.match(text, /Dry run: nothing was written/);
  assert.match(text, /will add "overdrive-lab"/);
});

test('malformed JSON is left untouched with a clear message', async () => {
  const h = tmpHome();
  const bad = '{ "mcpServers": { "a": 1, }  // comment\n';
  fs.writeFileSync(path.join(h, '.cursor', 'mcp.json'), bad);
  const { code, text } = await run(['--home', h, '--yes']);
  assert.equal(read(h, '.cursor', 'mcp.json'), bad);
  assert.match(text, /mcp\.json is not plain JSON/);
  assert.match(text, /Left untouched/);
  assert.equal(code, 1);
  // the other apps are still set up
  assert.ok(fs.existsSync(path.join(h, '.claude.json')));
});

test('without --yes it asks, and n changes nothing', async () => {
  const h = tmpHome();
  const before = snapshot(h);
  const r = await run(['--home', h], 'n\n');
  assert.deepEqual(snapshot(h), before);
  assert.match(r.text, /Go ahead\? \[y\/N\]/);
  assert.match(r.text, /Nothing was changed/);
});

test('without --yes, y goes ahead', async () => {
  const h = tmpHome(['.codex']);
  await run(['--home', h], 'y\n');
  assert.ok(fs.existsSync(path.join(h, '.codex', 'config.toml')));
});

test('a non-interactive run without --yes changes nothing', async () => {
  const h = tmpHome();
  const before = snapshot(h);
  const r = await run(['--home', h]);
  assert.equal(r.code, 1);
  assert.deepEqual(snapshot(h), before);
});

test('nothing detected: changes nothing and prints the claude.ai steps', async () => {
  const h = tmpHome([]);
  const r = await run(['--home', h, '--yes']);
  assert.equal(r.code, 0);
  assert.deepEqual(snapshot(h), {});
  assert.match(r.text, /Add custom connector/);
});

test('--only limits the apps; an existing codex table in another style counts as present', async () => {
  const h = tmpHome();
  fs.writeFileSync(path.join(h, '.codex', 'config.toml'), '[mcp_servers."overdrive-lab"]\nurl = "https://elsewhere.example"\n');
  await run(['--home', h, '--yes', '--only', 'codex']);
  assert.equal(read(h, '.codex', 'config.toml').match(/overdrive-lab/g).length, 1);
  assert.ok(!fs.existsSync(path.join(h, '.cursor', 'mcp.json')));
});

test("a skill file that is not ours is not overwritten", async () => {
  const h = tmpHome(['.claude']);
  const p = path.join(h, '.claude', 'skills', 'overdrive-lab');
  fs.mkdirSync(p, { recursive: true });
  fs.writeFileSync(path.join(p, 'SKILL.md'), '---\nname: something-else\n---\nmine\n');
  const r = await run(['--home', h, '--yes']);
  assert.equal(fs.readFileSync(path.join(p, 'SKILL.md'), 'utf8'), '---\nname: something-else\n---\nmine\n');
  assert.match(r.text, /is not the Overdrive Lab skill/);
});

test('bad options are refused', async () => {
  await assert.rejects(() => run(['--nope']), /Unknown option/);
});

test('a 0600 config keeps its mode after install', async () => {
  const h = tmpHome();
  const f = path.join(h, '.claude.json');
  fs.writeFileSync(f, '{}\n', { mode: 0o600 });
  fs.chmodSync(f, 0o600);
  await run(['--home', h, '--yes']);
  assert.equal(fs.statSync(f).mode & 0o777, 0o600);
  assert.ok(JSON.parse(read(h, '.claude.json')).mcpServers['overdrive-lab']);
});

test('a symlinked mcp.json stays a symlink and its target gets the entry', async () => {
  const h = tmpHome();
  const real = path.join(h, 'dotfiles-mcp.json');
  fs.writeFileSync(real, '{}\n');
  const link = path.join(h, '.cursor', 'mcp.json');
  fs.symlinkSync(real, link);
  await run(['--home', h, '--yes']);
  assert.ok(fs.lstatSync(link).isSymbolicLink());
  assert.deepEqual(JSON.parse(fs.readFileSync(real, 'utf8')).mcpServers['overdrive-lab'], { url: config.connectorUrl });
});

for (const [label, body] of [
  ['inline-table', '[mcp_servers]\noverdrive-lab = { url = "https://example.com/old" }\n'],
  ['dotted', 'mcp_servers.overdrive-lab.url = "https://example.com/old"\n'],
]) {
  test(`codex ${label} entry with another url is left byte-identical`, async () => {
    const h = tmpHome(['.codex']);
    const f = path.join(h, '.codex', 'config.toml');
    fs.writeFileSync(f, body);
    const { text } = await run(['--home', h, '--yes']);
    assert.equal(fs.readFileSync(f, 'utf8'), body);
    assert.match(text, /Left untouched/);
  });
}

test('claude.json step tells the user to quit Claude Code, and welcome says restart and /mcp', async () => {
  const h = tmpHome(['.claude']);
  const { text } = await run(['--home', h, '--yes']);
  assert.match(text, /quit Claude Code first: a running session can rewrite this file/);
  assert.match(text, /restart it after installing and check with \/mcp/);
});

test('a dangling symlinked mcp.json stays a link and its target is created 0600', async () => {
  const h = tmpHome(['.cursor']);
  const dot = path.join(h, 'dotfiles');
  fs.mkdirSync(dot);
  const link = path.join(h, '.cursor', 'mcp.json');
  fs.symlinkSync(path.join(dot, 'mcp.json'), link);
  await run(['--home', h, '--yes']);
  assert.ok(fs.lstatSync(link).isSymbolicLink());
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dot, 'mcp.json'), 'utf8')).mcpServers['overdrive-lab'], { url: config.connectorUrl });
  assert.equal(fs.statSync(path.join(dot, 'mcp.json')).mode & 0o777, 0o600);
});

for (const [label, body] of [
  ['quoted header with old url', '["mcp_servers"]\noverdrive-lab = { url = "https://old.example/mcp" }\n'],
  ['single-quoted header with old url', "['mcp_servers']\noverdrive-lab = { url = \"https://old.example/mcp\" }\n"],
  ['one-line inline mcp_servers with our name', 'mcp_servers = { overdrive-lab = { url = "https://old.example/mcp" } }\n'],
  ['inline mcp_servers without our name', 'mcp_servers = { other = { url = "https://x.example/mcp" } }\n'],
]) {
  test(`codex ${label}: left byte-identical and skipped`, async () => {
    const h = tmpHome(['.codex']);
    const f = path.join(h, '.codex', 'config.toml');
    fs.writeFileSync(f, body);
    const { text } = await run(['--home', h, '--yes', '--only', 'codex']);
    assert.equal(fs.readFileSync(f, 'utf8'), body);
    assert.match(text, /skipped/);
  });
}

test('a failing write is reported, other steps still run, Done count is right', async () => {
  const h = tmpHome(['.claude', '.cursor']);
  const ro = path.join(h, '.cursor');
  fs.chmodSync(ro, 0o555);
  try {
    if (process.getuid && process.getuid() === 0) return; // root ignores modes
    const { code, text } = await run(['--home', h, '--yes']);
    assert.notEqual(code, 0);
    assert.match(text, /could not .*\.cursor\/mcp\.json/);
    assert.match(text, /Left untouched/);
    assert.ok(fs.existsSync(path.join(h, '.claude.json')));
    assert.match(text, /Done: 2 changes made, 2 failed/);
  } finally { fs.chmodSync(ro, 0o755); }
});

test('a relative link inside a symlinked folder writes the real file, not a stray one', async () => {
  const h = tmpHome([]);
  fs.mkdirSync(path.join(h, 'dot', 'codex'), { recursive: true });
  fs.mkdirSync(path.join(h, 'dot', 'shared'), { recursive: true });
  fs.writeFileSync(path.join(h, 'dot', 'shared', 'cfg.toml'), 'model = "x"\n');
  fs.symlinkSync(path.join(h, 'dot', 'codex'), path.join(h, '.codex'));
  fs.symlinkSync('../shared/cfg.toml', path.join(h, 'dot', 'codex', 'config.toml'));
  const { code } = await run(['--home', h, '--yes', '--only', 'codex']);
  assert.equal(code, 0);
  assert.match(read(h, 'dot', 'shared', 'cfg.toml'), /\[mcp_servers\.overdrive-lab\]/);
  assert.equal(fs.existsSync(path.join(h, 'shared')), false);
});

// Anything unusual in config.toml is left alone with by-hand steps: a needless skip is harmless,
// a wrong append makes the file unreadable to Codex (round 4 review).
for (const [label, body] of [
  ['our name under another table', '[mcp_servers.other]\nurl = "https://x.example/mcp"\n\n[profiles]\noverdrive-lab = "x"\n'],
  ['an inline mcp_servers under another table', '[profiles.work]\nmcp_servers = { }\n'],
  ['a dotted mcp_servers key under another table', '[profiles.work]\nmcp_servers.overdrive-lab.url = "https://old.example/mcp"\n'],
  ['a markdown link in a root multi-line string, then inline mcp_servers', 'developer_instructions = """\nSee\n[docs](https://x.example)\n"""\nmcp_servers = { other = { url = "https://x" } }\n'],
  ['a nested root array, then a dotted key with our name', 'm = [\n  [1, 2],\n]\nmcp_servers.overdrive-lab.url = "https://old"\n'],
  ['a [x] line in a string inside [mcp_servers], then our name', '[mcp_servers]\nnote = """\n[x]\n"""\noverdrive-lab = { url = "https://old" }\n'],
]) {
  test(`codex ${label}: left byte-identical and skipped with by-hand steps`, async () => {
    const h = tmpHome(['.codex']);
    const f = path.join(h, '.codex', 'config.toml');
    fs.writeFileSync(f, body);
    const { text } = await run(['--home', h, '--yes', '--only', 'codex']);
    assert.equal(fs.readFileSync(f, 'utf8'), body);
    assert.match(text, /Left untouched/);
  });
}

test('codex with other plain tables gets the table appended once', async () => {
  const h = tmpHome(['.codex']);
  const f = path.join(h, '.codex', 'config.toml');
  const body = '[mcp_servers.other]\nurl = "https://x.example/mcp"\n\n[profiles.work]\nmodel = "y"\n';
  fs.writeFileSync(f, body);
  const { code } = await run(['--home', h, '--yes', '--only', 'codex']);
  assert.equal(code, 0);
  const after = fs.readFileSync(f, 'utf8');
  assert.ok(after.startsWith(body));
  assert.equal((after.match(/^\[mcp_servers\.overdrive-lab\]/gm) || []).length, 1);
});

for (const [label, body] of [
  ['an escaped name in a table header', '[mcp_servers."overdrive\\u002dlab"]\nurl = "https://old"\n'],
  ['an escaped dotted key', '[mcp_servers]\n"overdrive\\u002dlab".url = "https://old"\n'],
  ['an escaped mcp_servers inline table', '"mcp\\u005fservers" = { other = { url = "x" } }\n'],
]) {
  test(`codex ${label}: left byte-identical and skipped`, async () => {
    const h = tmpHome(['.codex']);
    const f = path.join(h, '.codex', 'config.toml');
    fs.writeFileSync(f, body);
    const { text } = await run(['--home', h, '--yes', '--only', 'codex']);
    assert.equal(fs.readFileSync(f, 'utf8'), body);
    assert.match(text, /Left untouched/);
  });
}

test('codex: a table added while the prompt is open is not appended twice', async () => {
  const h = tmpHome(['.codex']);
  const f = path.join(h, '.codex', 'config.toml');
  fs.writeFileSync(f, 'model = "x"\n');
  const late = 'model = "x"\n\n[mcp_servers.overdrive-lab]\nurl = "https://old"\n';
  const stdin = new PassThrough();
  stdin.isTTY = true;
  const stdout = new PassThrough();
  let text = '';
  stdout.on('data', (d) => { text += d; });
  const pending = main(['--home', h, '--only', 'codex'], { stdin, stdout, stderr: new PassThrough() });
  setTimeout(() => { fs.writeFileSync(f, late); stdin.end('y\n'); }, 20);
  await pending;
  assert.equal(fs.readFileSync(f, 'utf8'), late);
});

test('codex: a skip found at write time keeps its by-hand lines intact', async () => {
  const h = tmpHome(['.codex']);
  const f = path.join(h, '.codex', 'config.toml');
  fs.writeFileSync(f, 'model = "x"\n');
  const late = 'model = "x"\n"mcp\\u005fservers" = {}\n';
  const stdin = new PassThrough();
  stdin.isTTY = true;
  const stdout = new PassThrough();
  let text = '';
  stdout.on('data', (d) => { text += d; });
  const pending = main(['--home', h, '--only', 'codex'], { stdin, stdout, stderr: new PassThrough() });
  setTimeout(() => { fs.writeFileSync(f, late); stdin.end('y\n'); }, 20);
  await pending;
  assert.equal(fs.readFileSync(f, 'utf8'), late);
  assert.match(text, /^  url = "https:\/\/mcp\.overdrivelab\.com\/mcp"$/m);
  assert.doesNotMatch(text, /\.\. Left untouched|mcp"\. Left untouched/);
});

test('antigravity gets serverUrl in ~/.gemini/config/mcp_config.json, other servers kept', async () => {
  const h = tmpHome(['.gemini/antigravity', '.gemini/config']);
  fs.writeFileSync(path.join(h, '.gemini', 'config', 'mcp_config.json'), '{\n  "mcpServers": {\n    "other": { "serverUrl": "https://o.example/mcp" }\n  }\n}\n');
  const { code, text } = await run(['--home', h, '--yes']);
  assert.equal(code, 0);
  const d = JSON.parse(read(h, '.gemini', 'config', 'mcp_config.json'));
  assert.deepEqual(Object.keys(d.mcpServers), ['other', 'overdrive-lab']);
  assert.deepEqual(d.mcpServers['overdrive-lab'], { serverUrl: config.connectorUrl });
  assert.match(text, /Found: Antigravity/);
  assert.match(text, /Authenticate on overdrive-lab/);
  // no skill is written for Antigravity
  assert.ok(!fs.existsSync(path.join(h, '.agents')));
  const again = await run(['--home', h, '--yes']);
  assert.match(again.text, /already in/);
});

test('--only antigravity creates ~/.gemini/config/mcp_config.json when it is missing', async () => {
  const h = tmpHome(['.gemini/config']);
  const { code } = await run(['--home', h, '--yes', '--only', 'antigravity']);
  assert.equal(code, 0);
  assert.deepEqual(JSON.parse(read(h, '.gemini', 'config', 'mcp_config.json')).mcpServers['overdrive-lab'], { serverUrl: config.connectorUrl });
});

test('vscode gets an http entry under "servers" in its user mcp.json', async () => {
  const h = tmpHome([]);
  const dir = vscodeUserDir(h);
  fs.mkdirSync(dir, { recursive: true });
  const { code, text } = await run(['--home', h, '--yes']);
  assert.equal(code, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'mcp.json'), 'utf8')), { servers: { 'overdrive-lab': { type: 'http', url: config.connectorUrl } } });
  assert.match(text, /Found: VS Code/);
});

test('vscode mcp.json with comments is left byte-identical and skipped', async () => {
  const h = tmpHome([]);
  const dir = vscodeUserDir(h);
  fs.mkdirSync(dir, { recursive: true });
  const jsonc = '{\n  // my servers\n  "servers": {}\n}\n';
  fs.writeFileSync(path.join(dir, 'mcp.json'), jsonc);
  const { code, text } = await run(['--home', h, '--yes']);
  assert.equal(code, 1);
  assert.equal(fs.readFileSync(path.join(dir, 'mcp.json'), 'utf8'), jsonc);
  assert.match(text, /not plain JSON/);
});

test('vscodeUserDir follows each platform', () => {
  assert.equal(vscodeUserDir('/h', 'darwin'), path.join('/h', 'Library', 'Application Support', 'Code', 'User'));
  assert.equal(vscodeUserDir('/h', 'linux'), path.join('/h', '.config', 'Code', 'User'));
  assert.equal(vscodeUserDir('/h', 'win32'), path.join('/h', 'AppData', 'Roaming', 'Code', 'User'));
});

test('antigravity: an older install with a plain ~/.gemini/antigravity/mcp_config.json gets the entry there', async () => {
  const h = tmpHome(['.gemini/antigravity']);
  const own = path.join(h, '.gemini', 'antigravity', 'mcp_config.json');
  fs.writeFileSync(own, '{"mcpServers": {}}\n');
  const { code } = await run(['--home', h, '--yes']);
  assert.equal(code, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(own, 'utf8')).mcpServers['overdrive-lab'], { serverUrl: config.connectorUrl });
  assert.ok(!fs.existsSync(path.join(h, '.gemini', 'config', 'mcp_config.json')));
});

test('antigravity: the linked app path writes the real ~/.gemini/config file and keeps the link', async () => {
  const h = tmpHome(['.gemini/antigravity', '.gemini/config']);
  const real = path.join(h, '.gemini', 'config', 'mcp_config.json');
  fs.writeFileSync(real, '{}\n');
  const own = path.join(h, '.gemini', 'antigravity', 'mcp_config.json');
  fs.symlinkSync('../config/mcp_config.json', own);
  await run(['--home', h, '--yes']);
  assert.ok(fs.lstatSync(own).isSymbolicLink());
  assert.deepEqual(JSON.parse(fs.readFileSync(real, 'utf8')).mcpServers['overdrive-lab'], { serverUrl: config.connectorUrl });
});

test('vscodeUserDir uses %APPDATA% on Windows when given', () => {
  assert.equal(vscodeUserDir('/h', 'win32', '/roam'), path.join('/roam', 'Code', 'User'));
});
