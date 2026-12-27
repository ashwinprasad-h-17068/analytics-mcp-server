# Zoho Analytics Plugins Compatible MCP Server

[![NPM Version](https://img.shields.io/npm/v/zoho-analytics-mcp-server)](https://www.npmjs.com/package/zoho-analytics-mcp-server)
[![NPM Downloads](https://img.shields.io/npm/dm/zoho-analytics-mcp-server)](https://www.npmjs.com/package/zoho-analytics-mcp-server)

A Node.js implementation of the Zoho Analytics Model Context Protocol (MCP) Server that works together with Zoho Analytics Agent Skills to provide seamless integration between Zoho Analytics and MCP Hosts such as VS Code, Claude Desktop, Cursor, and more.

## Overview

The Zoho Analytics MCP Server enables direct access to your Zoho Analytics data through MCP-compatible applications. This NPM package provides a lightweight, Docker-free alternative that makes it easy to integrate Zoho Analytics into your MCP workflows.

**Key Benefits:**
- Direct access to Zoho Analytics data from MCP-compatible applications
- No Docker dependency - runs directly with Node.js
- Easy configuration through environment variables
- Support for multiple MCP hosts

## Prerequisites

Before using the Zoho Analytics MCP Server, ensure you have:

- **Node.js** - Latest LTS version recommended
- **MCP Host Application** - Such as VS Code with GitHub Copilot extension, Claude Desktop, or Cursor
- **Zoho OAuth Credentials** - Client ID and Client Secret (see [Authentication Setup](#authentication-setup))

## Quick Start

### Installation

This MCP Server is installable and usable via Zoho Analytics Agents plugin via Zoho Analytics Marketplace.

1. Add Marketplace

In Claude Code CLI, add Zoho Analytics Marketplace by running the following command:

```bash
/plugin marketplace add zoho/analytics-mcp-server
```

2. Install the Plugin

After installing the marketplace, install the plugin by running the following command:

```bash
/plugin install zoho/analytics-mcp-server
``` 

Claude Code CLI will prompt you for your Zoho Analytics OAuth Client ID and Client Secret. Refer to the below section for detailed authentication setup.


### Authentication Setup

The server signs in to Zoho from your browser, so you only need to register an application once:

1. Go to the [Zoho API Console](https://api-console.zoho.com/) (use the console of your data center, e.g. `api-console.zoho.in`).
2. Create a **Mobile-based Application**.
3. Set the **Authorized Redirect URI** to `http://127.0.0.1:47811/callback`.
4. Copy the **Client ID** and **Client Secret** into the server configuration.

The first time a tool is run, your browser opens Zoho's consent page. After you approve, the server continues on its own. If you have not approved within 55 seconds, or no browser can be opened, the tool returns the sign-in link instead: open it, approve, and run the request again. The link stays valid for 10 minutes.

- **Where the sign-in is kept:** the refresh token is saved, encrypted with a key derived from your client secret, in `ALLOWED_FILE_ROOT/.zoho-analytics-mcp/`. The server's file tools cannot read that folder, but other programs running as your user can.
- **Signing out:** delete that folder. This removes the local copy only; it does not revoke the token at Zoho.
- **Remote machines and containers:** Zoho redirects your browser to `127.0.0.1`, which must reach the machine running the server. Over SSH, forward the port first (`ssh -L 47811:127.0.0.1:47811 user@host`). In Docker on Linux, use host networking.
- **Upgrading from a Self Client:** `ANALYTICS_REFRESH_TOKEN` is no longer used. Register a Mobile-based Application and replace your Client ID and Client Secret.

For details, see Zoho's [OAuth documentation for mobile and desktop apps](https://www.zoho.com/developer/oauth/mobile-and-desktop-apps/overview.html).

## Configuration

### Environment Variables

#### Required Variables

| Variable | Description |
|----------|-------------|
| `ANALYTICS_CLIENT_ID` | Your Zoho Analytics OAuth client ID |
| `ANALYTICS_CLIENT_SECRET` | Your Zoho Analytics OAuth client secret |
| `ANALYTICS_ORG_ID` | Your Zoho Analytics organization ID |
| `ACCOUNTS_SERVER_URL` | Your Zoho Accounts Domain URL (typically `<your-accounts-uri>`) |
| `ANALYTICS_SERVER_URL` | Your Zoho Analytics API Domain URL (typically `<your-analytics-uri>`) |
| `ALLOWED_FILE_ROOT` | Directory the server may read and write files in; your sign-in is also saved here |

#### Optional Sign-in Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `OAUTH_REDIRECT_URI` | `http://127.0.0.1:47811/callback` | Loopback redirect URI; must match the one registered in the API Console |
| `OAUTH_WAIT_SECONDS` | `55` | How long a tool call waits for you to sign in before returning the link |

#### Optional Code Mode Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `CODEMODE_TIMEOUT_MS` | `60000` | Wall-clock limit for one `execute_code` run |
| `CODEMODE_MEMORY_MB` | `64` | Sandbox memory limit |
| `CODEMODE_MAX_TOOL_CALLS` | `50` | Maximum tool calls per `execute_code` run |
| `CODEMODE_MAX_OUTPUT_CHARS` | `100000` | Maximum size of the returned result and of the captured logs |

## Exposed MCP Tools

| Tool | Purpose |
|------|---------|
| `execute_analytics_tool` | Runs a single Zoho Analytics operation by name |
| `get_signature` | Returns TypeScript signatures (arguments and the typed `data` result) for the given operations |
| `execute_code` | Runs JavaScript in a QuickJS (WebAssembly) sandbox where every operation is available as `await tools.<toolName>(args)` |

### Response envelope

Every operation returns the same JSON envelope. The operation's result is in `data`; its type is published through `get_signature`.

```json
{ "status": "success" | "error", "messages": ["hints, warnings, next steps"], "errors": [{ "message": "...", "code": 7101, "path": "argName" }], "data": { } }
```

In `execute_code`, a failed call rejects with an `Error` carrying `.errors` and `.messages`. Set `VALIDATE_TOOL_RESPONSES=1` during development to log (stderr) any handler whose `data` does not match its declared DTO.

### Support

For issues and questions, contact Zoho support for account-related issues
