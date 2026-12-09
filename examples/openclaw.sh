#!/bin/sh
# Adds Overdrive Lab to OpenClaw's MCP list with sign-in turned on.
openclaw mcp set overdrive-lab '{"url":"https://mcp.overdrivelab.com/mcp","transport":"streamable-http","auth":"oauth"}'
