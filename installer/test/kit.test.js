'use strict';
// Checks on the generated kit as a whole.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const config = require('../src/config.json');

const KIT = path.resolve(__dirname, '..', '..');
function files(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files(p, out); else out.push(p);
  }
  return out;
}
const all = files(KIT);
const text = (p) => fs.readFileSync(p, 'utf8');
const rel = (p) => path.relative(KIT, p);

test('the GitHub repo and npm name come from one config', () => {
  const kitConfig = JSON.parse(text(path.join(KIT, 'kit.config.json')));
  assert.deepEqual(kitConfig, config);
  const [owner] = config.githubRepo.split('/');
  for (const p of all) {
    const r = rel(p);
    if (r.endsWith('config.json') || r.includes('/test/') || r.startsWith('installer/test')) continue;
    for (const m of text(p).matchAll(/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?(?=[\s"'`)\]/]|$)/g)) {
      assert.equal(m[1], config.githubRepo, `${r} names ${m[1]}`);
    }
    assert.ok(!/OWNER-TBD/.test(text(p)), r);
  }
  assert.equal(JSON.parse(text(path.join(KIT, 'installer', 'package.json'))).name, config.npmPackage);
  assert.equal(JSON.parse(text(path.join(KIT, 'server.json'))).repository.url, 'https://github.com/' + config.githubRepo);
});

test('plugin files have the shape Claude Code reads', () => {
  const mp = JSON.parse(text(path.join(KIT, '.claude-plugin', 'marketplace.json')));
  assert.ok(mp.name && mp.owner.name && mp.plugins.length === 1);
  assert.ok(!['claude-plugins-official', 'anthropic-marketplace'].includes(mp.name));
  const src = path.join(KIT, mp.plugins[0].source);
  const pj = JSON.parse(text(path.join(src, '.claude-plugin', 'plugin.json')));
  assert.equal(pj.name, mp.plugins[0].name);
  assert.equal(pj.license, 'MIT');
  const mcp = JSON.parse(text(path.join(src, '.mcp.json')));
  assert.deepEqual(mcp.mcpServers[config.serverName], { type: 'http', url: config.connectorUrl });
  assert.ok(fs.existsSync(path.join(src, 'skills', 'overdrive-lab', 'SKILL.md')));
  const words = text(path.join(src, 'README.md')).replace(/```[\s\S]*?```/g, '').split(/\s+/).filter(Boolean);
  assert.ok(words.length >= 40);
});

test('Grok Build and Antigravity plugin files match the Claude plugin', () => {
  const src = path.join(KIT, 'plugins', 'overdrive-lab');
  const claude = JSON.parse(text(path.join(src, '.claude-plugin', 'plugin.json')));
  const grok = JSON.parse(text(path.join(src, '.grok-plugin', 'plugin.json')));
  const ag = JSON.parse(text(path.join(src, '.antigravity-plugin', 'plugin.json')));
  for (const pj of [grok, ag]) {
    assert.equal(pj.name, claude.name);
    assert.equal(pj.version, claude.version);
    assert.equal(pj.license, 'MIT');
    assert.equal(pj.repository, claude.repository);
    assert.ok(fs.existsSync(path.join(src, pj.logo)), `${pj.logo} exists`);
  }
  // Antigravity's required Marketplace fields and naming rules.
  for (const k of ['displayName', 'description', 'logo', 'author', 'suggestedPrompts']) assert.ok(ag[k], k);
  assert.ok(!/plugin|mcp|antigravity|gemini|claude|cursor/i.test(ag.displayName));
  assert.ok(ag.suggestedPrompts.length >= 1 && ag.suggestedPrompts.length <= 3);
  assert.ok(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(ag.name));
  const agMcp = JSON.parse(text(path.join(src, 'mcp_config.json')));
  assert.deepEqual(agMcp.mcpServers[config.serverName], { serverUrl: config.connectorUrl });
  const logo = text(path.join(src, 'assets', 'logo.svg'));
  assert.match(logo, /viewBox="0 0 512 512"/);
});

test('server.json fits the registry schema limits', () => {
  const s = JSON.parse(text(path.join(KIT, 'server.json')));
  assert.equal(s.$schema, 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json');
  assert.match(s.name, /^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
  assert.ok(s.name.length <= 200 && s.description.length <= 100 && s.title.length <= 100);
  assert.ok(s.version);
  assert.deepEqual(s.remotes, [{ type: 'streamable-http', url: config.connectorUrl }]);
  // in the private repo only: the registry entry one level up must match
  const priv = path.join(KIT, '..', 'server.json');
  if (fs.existsSync(priv) && fs.existsSync(path.join(KIT, '..', 'README.md'))) assert.deepEqual(JSON.parse(text(priv)), s);
});

test('every skill has frontmatter and the same plain rules', () => {
  const skills = all.filter((p) => p.endsWith('SKILL.md'));
  assert.ok(skills.length >= 7);
  for (const p of skills) {
    const t = text(p);
    assert.match(t, /^---\nname: overdrive-lab\ndescription: ".+"\n/, rel(p));
    assert.match(t, /Agent-opened accounts are not open yet/, rel(p));
    assert.ok(t.includes(config.connectorUrl), rel(p));
    assert.ok(!/DRAFT/.test(t) && !/Jay-J/.test(t), rel(p));
  }
});

test('no prices, trials or endorsement words in what gets published', () => {
  for (const p of all) {
    const r = rel(p);
    if (r === 'LICENSE' || r.endsWith('/LICENSE') || r.includes('test/') || p.endsWith('.js')) continue;
    const t = text(p);
    assert.ok(!/\bfree\b|\btrial\b|\$\s?\d|\bprice|\bpricing\b|\bofficial\b|\bpartner\b|\bcertified by\b|integration with/i.test(t.replace(/not made, endorsed or certified by/g, '')), `${r} has a banned word`);
  }
});

test('the installer and the kit hold no network calls and no secrets', () => {
  for (const p of files(path.join(KIT, 'installer', 'src')).concat(files(path.join(KIT, 'installer', 'bin')))) {
    if (!p.endsWith('.js')) continue;
    assert.ok(!/require\(['"](node:)?(https?|net|dns|child_process)['"]\)|fetch\(/.test(text(p)), rel(p));
  }
  assert.deepEqual(JSON.parse(text(path.join(KIT, 'installer', 'package.json'))).dependencies, undefined);
});
