# Overdrive Lab plugin for Claude Code

This plugin connects Claude Code to Overdrive Lab, a tool that helps a brand write, schedule and publish its social media posts and then see how they did. It adds one remote server, `overdrive-lab`, at https://mcp.overdrivelab.com/mcp, and one skill that tells Claude how to use it well.

You need an Overdrive Lab account. Agent-opened accounts are not open yet, so make your account at https://overdrivelab.com first.

## Install

```
/plugin marketplace add shifteddevlabs/overdrive-lab-agents
/plugin install overdrive-lab@overdrive-lab
```

Then run `/mcp`, choose `overdrive-lab` and choose **Authenticate**. You sign in with your email and the one-time code Overdrive Lab sends you. There is no API key.

## What it holds

The plugin has no code that runs on your machine. It is a server address and a plain-text skill. Overdrive Lab is independent and is not made, endorsed or certified by Anthropic.
