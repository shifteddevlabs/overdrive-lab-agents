# overdrive-lab-agents

Adds Overdrive Lab to the AI coding apps on your computer: the connector (https://mcp.overdrivelab.com/mcp) and a short skill that tells the agent how to use it.

```bash
npx overdrive-lab-agents
```

It looks for Claude Code (`~/.claude`), Codex (`~/.codex`) and Cursor (`~/.cursor`). For each one it finds, it shows exactly what it will add and asks y/N. It never overwrites or reorders your other settings, and a second run changes nothing.

Claude Code users: quit Claude Code before running this (a running session can rewrite `~/.claude.json`), then restart it afterwards and check with `/mcp`.

| Flag | What it does |
|---|---|
| `--yes`, `-y` | Do not ask; go ahead |
| `--dry-run` | Show what would change and write nothing |
| `--home <dir>` | Use this folder instead of your home folder (for tests) |
| `--only <app>` | Only `claude-code`, `codex` or `cursor`; repeat for more than one |

It has no dependencies and needs Node 18 or newer. It makes no network calls. Afterwards, ask your agent to connect Overdrive Lab and sign in with the code Overdrive Lab emails you. You need an Overdrive Lab account first (https://overdrivelab.com).

Overdrive Lab is independent and is not made, endorsed or certified by the apps named here.
