# Overdrive Lab for AI agents

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-shifteddevlabs-overdrive-lab-agents-8324dc89/badge.svg)](https://www.tensorblock.co/mcp/servers/github-shifteddevlabs-overdrive-lab-agents-8324dc89)

Overdrive Lab manages a brand's social media posts. This repository holds the skills, examples and registry entry that let AI agents and apps use it. The service itself is one remote MCP server:

```
https://mcp.overdrivelab.com/mcp
```

It speaks Streamable HTTP and signs in with OAuth: you enter your account's email and type the one-time code sent there. There is no API key.

> You need an Overdrive Lab account to use it. Agent-opened accounts, where an agent signs itself up, are not open yet. Make your account at https://overdrivelab.com, then connect your agent.

## Quick start

```bash
npx overdrive-lab-agents
```

It finds Claude Code, Codex, Cursor, Antigravity and VS Code on your computer, shows what it will add, asks y/N, and adds the connector (and a skill for Claude Code, Codex and Cursor). Then ask your agent: "Connect Overdrive Lab and sign in." Type the code Overdrive Lab emails you. See [installer/](installer/).

## What an agent can do

- Learn a brand's voice once and use it in every post.
- Turn one idea into a post shaped for each network.
- Keep a review queue, schedule, and publish.
- Attach the owner's own video from a link or a direct upload.
- Read where each post is and how posts did over the last 30 days.

## Install by app

| App | How |
|---|---|
| Claude (web, desktop, phone) | Settings, Connectors, Add custom connector. Name it Overdrive Lab, paste the address above, then Connect and sign in with the emailed code. Your plan or workspace must allow custom connectors; in a team workspace an owner adds it. |
| Claude Code | `/plugin marketplace add shifteddevlabs/overdrive-lab-agents` then `/plugin install overdrive-lab@overdrive-lab`, or `npx overdrive-lab-agents` |
| Codex | `npx overdrive-lab-agents`, or [examples/codex-config.toml](examples/codex-config.toml) then `codex mcp login overdrive-lab` |
| Cursor | `npx overdrive-lab-agents`, or the Connect to Cursor button on overdrivelab.com's AI apps settings, or [examples/cursor-mcp.json](examples/cursor-mcp.json) |
| Antigravity (app and IDE) | `npx overdrive-lab-agents`, then Plugins, MCP Servers, Authenticate on overdrive-lab. By hand: add `"overdrive-lab": {"serverUrl": "https://mcp.overdrivelab.com/mcp"}` under `mcpServers` in `~/.gemini/config/mcp_config.json` |
| VS Code | `npx overdrive-lab-agents`, or the Connect to VS Code button on overdrivelab.com's AI apps settings, then Chat in Agent mode |
| Grok Bot | Connect apps, Add a custom connector: name Overdrive Lab, server URL https://mcp.overdrivelab.com/mcp, then Connect |
| Grok | grok.com, Connectors, New Connector, Custom; for Grok Build: `grok mcp add --transport http overdrive-lab https://mcp.overdrivelab.com/mcp` and [skills/grok](skills/grok/overdrive-lab/SKILL.md) |
| OpenClaw | [examples/openclaw.sh](examples/openclaw.sh) and [skills/openclaw](skills/openclaw/overdrive-lab/SKILL.md) |
| Hermes | [examples/hermes-config.yaml](examples/hermes-config.yaml) and [skills/hermes](skills/hermes/overdrive-lab/SKILL.md) |
| Gemini CLI | `gemini extensions install https://github.com/shifteddevlabs/overdrive-lab-agents` |

## What needs a person

- The sign-in code goes to the account's inbox. Whoever reads that inbox can enter it.
- Each social platform's own sign-in and Allow page. Two-step codes and other platform checks stay with the account holder.
- YouTube and TikTok ask the account holder for their own consent choices.
- Pinterest may ask the account holder to confirm a Pin's title, board and link.
- A yes before a post goes live. Skills tell the agent to ask, unless you say to go ahead.

## What this repository is not

It is not Overdrive Lab's source code, and it holds no keys. The skills are plain text; the only thing that runs on your machine is the optional installer, which has no dependencies and makes no network calls.

Overdrive Lab is independent. It is not made, endorsed or certified by the apps named here; the names only say which apps it works with.

The skills in this repository are generated from one source. Please do not edit them by hand.

## Links

[overdrivelab.com/agents](https://overdrivelab.com/agents) · [Privacy](https://overdrivelab.com/privacy) · [Terms](https://overdrivelab.com/terms) · [Contact](https://overdrivelab.com/contact)

MIT license.
