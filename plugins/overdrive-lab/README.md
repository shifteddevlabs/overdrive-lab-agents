# Overdrive Lab plugin

This plugin connects your agent to Overdrive Lab, a tool that helps a brand write, schedule and publish its social media posts and then see how they did. It adds one remote server, `overdrive-lab`, at https://mcp.overdrivelab.com/mcp, and one skill that tells the agent how to use it well. It works with Claude Code, Grok Build and Antigravity.

You need an Overdrive Lab account. Agent-opened accounts are not open yet, so make your account at https://overdrivelab.com first.

## Install

Claude Code:

```
/plugin marketplace add shifteddevlabs/overdrive-lab-agents
/plugin install overdrive-lab@overdrive-lab
```

Then run `/mcp`, choose `overdrive-lab` and choose **Authenticate**.

Grok Build and Antigravity: point the app at https://github.com/shifteddevlabs/overdrive-lab-agents (folder `plugins/overdrive-lab`), or install `overdrive-lab` from the app's plugin marketplace once it is listed there. The app asks you to sign in the first time it connects.

## Sign-in, network and credentials

- **Sign-in:** OAuth. You enter your account's email and type the one-time code Overdrive Lab sends there. There is no API key and nothing to paste.
- **Network:** the only address the plugin calls is `https://mcp.overdrivelab.com/mcp` (sign-in pages on `mcp.overdrivelab.com`, account pages on `overdrivelab.com`).
- **Credentials:** none are stored in the plugin. Your app keeps the sign-in token it is given, and you can revoke it from your Overdrive Lab account.

## What it holds

The plugin has no code that runs on your machine. It is a server address, a plain-text skill and a logo. Overdrive Lab is independent and is not made, endorsed or certified by Anthropic, xAI or Google.
