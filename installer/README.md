# overdrive-lab-agents

Adds Overdrive Lab to the AI apps on your computer: the connector (https://mcp.overdrivelab.com/mcp), plus a short skill that tells the agent how to use it in Claude Code, Codex and Cursor.

```bash
npx overdrive-lab-agents
```

It looks for Claude Code (`~/.claude`), Codex (`~/.codex`), Cursor (`~/.cursor`), Antigravity, the app and the IDE (`~/.gemini/config/mcp_config.json`), and VS Code (the default profile's user `mcp.json`; Insiders, VSCodium and other profiles are not covered yet). For each one it finds, it shows exactly what it will add and asks y/N. It never overwrites or reorders your other settings, and a second run changes nothing.

Claude Code users: quit Claude Code before running this (a running session can rewrite `~/.claude.json`), then restart it afterwards and check with `/mcp`.

| Flag | What it does |
|---|---|
| `--yes`, `-y` | Do not ask; go ahead |
| `--dry-run` | Show what would change and write nothing |
| `--home <dir>` | Use this folder instead of your home folder (for tests) |
| `--only <app>` | Only `claude-code`, `codex`, `cursor`, `antigravity` or `vscode`; repeat for more than one |

It has no dependencies and needs Node 18 or newer. It makes no network calls. Afterwards, ask your agent to connect Overdrive Lab and sign in with the code Overdrive Lab emails you. In Antigravity, open Plugins, then MCP Servers, and choose Authenticate on overdrive-lab. In VS Code, open Chat in Agent mode and allow overdrive-lab to start. You need an Overdrive Lab account first (https://overdrivelab.com).

Overdrive Lab is independent and is not made, endorsed or certified by the apps named here.
