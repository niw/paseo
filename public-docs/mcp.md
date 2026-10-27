---
title: MCP server
description: Configure built-in Paseo agent tools, provider tool policies, and the external HTTP MCP server with Bearer tokens, OAuth 2.1, and isolated tunnels.
nav: MCP server
order: 33
category: Automate
---

# MCP server

Paseo exposes its automation surface in two places: built-in Paseo tools for agents running inside Paseo, and an optional external HTTP MCP server for clients outside Paseo. Use the [MCP tools reference](/docs/reference/mcp) for every tool name, scope, parameter, and permission requirement.

## Built-in Paseo tools

Agents launched by Paseo receive Paseo's built-in tool catalog automatically (`daemon.tools.enabled: true` by default). The catalog includes 71 built-in tools across four groups, plus any tools registered by installed plugins.

| Setting                              | Default | Tools included                                                                                                                          |
| ------------------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `daemon.tools.enabled`               | `true`  | Master switch for built-in Paseo tools and plugin tools in Paseo-launched agents.                                                       |
| `daemon.tools.groups.orchestration`  | `true`  | Hosts, providers, profiles, [workspaces](/docs/reference/mcp#workspaces), [agents](/docs/reference/mcp#agents), scripts, and terminals. |
| `daemon.tools.groups.schedules`      | `true`  | [Schedules and heartbeats](/docs/reference/mcp#schedules-and-heartbeats).                                                               |
| `daemon.tools.groups.changeRequests` | `true`  | Pull request and merge request watches.                                                                                                 |
| `daemon.tools.groups.browser`        | `false` | [Browser tools](/docs/reference/mcp#browser-tools) (requires [browser automation](/docs/browser)).                                      |

Manage these toggles in **Settings → Host → Tools & prompts** under **Enable tools**, or under `daemon.tools` in [`config.json`](/docs/reference/configuration#configjson). If `daemon.tools` is absent, Paseo reads the older `daemon.mcp.injectIntoAgents` and `daemon.browserTools.enabled` settings. Start a new agent or reload an existing agent after changing tool settings.

Paseo delivers built-in tools natively in-process for Claude, Pi, OpenCode, and Oh My Pi. Other providers connect over the daemon's internal HTTP endpoint (`/_internal/mcp/agents`) authenticated with a per-agent 256-bit capability token. Because Claude receives built-in tools in-process through the Claude Agent SDK, built-in tools work on older Claude Code binaries without extra configuration. External HTTP or stdio MCP servers injected by Paseo (such as custom or plugin MCP servers) require Claude Code `2.1.326` or later. On older binaries, Paseo skips those external servers with a session warning while keeping built-in tools and `.mcp.json` active.

Workspaces decide where work runs, and parentage decides who owns it:

- An agent calling `create_agent` without `workspaceId` launches a subagent in its own workspace.
- Passing `workspaceId` places that subagent in another workspace without detaching it from its parent.
- An external MCP caller without `workspaceId` gets a new local workspace.

## Limit Paseo tools by provider

Use `agents.providers.<id>.paseoTools` when different provider configurations should receive different subsets of the built-in tool catalog. Keep `daemon.tools.enabled` set to `true`, then attach `paseoTools` to the exact provider IDs you launch:

```json
{
  "$schema": "https://paseo.sh/schemas/paseo.config.v1.json",
  "version": 1,
  "daemon": {
    "tools": {
      "enabled": true
    }
  },
  "agents": {
    "providers": {
      "codex-lead": {
        "extends": "codex",
        "label": "Codex Lead"
      },
      "codex-worker": {
        "extends": "codex",
        "label": "Codex Worker",
        "paseoTools": {
          "disabledTools": ["create_agent", "send_agent_prompt", "kill_agent"]
        }
      },
      "codex-isolated": {
        "extends": "codex",
        "label": "Codex Isolated",
        "paseoTools": {
          "enabled": false
        }
      }
    }
  }
}
```

Run `paseo reload` after editing [`config.json`](/docs/reference/configuration#configjson), then start a new agent or reload an existing agent. Running sessions keep the catalog they received at launch.

- Omitting `paseoTools` exposes the full enabled catalog.
- Setting `enabled: false` removes built-in Paseo tools for that provider ID.
- Listing exact tool IDs in `disabledTools` hides only those tools.
- Custom provider definitions do not inherit `paseoTools` through `extends`. Configure each custom provider ID separately.
- Browser tools still require `daemon.tools.groups.browser: true` and a connected browser host. The voice-only `speak` tool is separate from this policy.

This setting limits the tool catalog presented to an agent. It is not a security boundary for an agent that can access the host through a shell.

## External MCP server

The external MCP server exposes Paseo's top-level tools over stateless JSON-RPC HTTP so clients outside Paseo (such as Claude, ChatGPT, Claude Code, Codex, Cursor, or custom scripts) can read state and orchestrate agents. It is off by default (`daemon.mcpServer.enabled: false`).

When enabled, the server mounts `POST /mcp` on the daemon's HTTP address (`http://127.0.0.1:6767/mcp` by default, with `/mcp/agents` aliased to `/mcp` on the daemon port for older client configurations). Non-`POST` requests return `405`. Requests to `/mcp` carrying a browser `Origin` header are rejected with `403` even when authentication is off, so web pages cannot call the endpoint.

The external server exposes up to 40 top-level tools filtered strictly by caller permissions. It does not depend on `daemon.tools.enabled` and never exposes agent-only tools such as `browser_*`, heartbeats, durable agent subscriptions, `speak`, or plugin tools.

The external server has no CLI command. `paseo mcp` runs the separate [MCP gateway](#mcp-gateway). Configure the external server in **Settings → Host → MCP Server**, or edit `daemon.mcpServer` in [`config.json`](/docs/reference/configuration#configjson) and run `paseo reload`.

### Isolated ephemeral tunnel and custom URL

Every active URL shown under **URLs** in **Settings → Host → MCP Server** works at the same time:

- **Local and network addresses:** served directly on the daemon's `daemon.listen` address.
- **Tunnel:** select **Add tunnel** and pick a tunnel provider to publish an HTTPS URL for cloud clients. Enabling a tunnel requires **Bearer tokens** or **OAuth** to be on. Paseo starts a dedicated loopback HTTP server on `127.0.0.1:0` (an OS-assigned ephemeral port) exposing only `/mcp` and OAuth routes. Every other path returns `404`, so the web UI, `/ws`, `/api/*`, and `/_internal/*` are never exposed through the tunnel. Ephemeral tunnel URLs change when restarted, so cloud clients must reconnect after a tunnel restart.
- **Custom URL:** set `daemon.mcpServer.publicUrl` (must use `https`, or `http` for loopback) when forwarding through your own reverse proxy. Add the proxy's hostname to `daemon.hostnames` in `config.json` so DNS-rebinding checks permit it.

### Authentication

`daemon.mcpServer.auth` provides two independent authentication switches:

- **Bearer tokens** (`daemon.mcpServer.auth.bearerTokens`, default `true`): clients send `Authorization: Bearer <token>`. Tokens use the `pmcp_...` format, are displayed once when created, and are stored only as SHA-256 hashes in `$PASEO_HOME/paseo.db`. Revoking a token ends its access on the next request.
- **OAuth 2.1 with PKCE (`S256`)** (`daemon.mcpServer.auth.oauth`, default `false`): exposes OAuth discovery metadata at `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server` and stateless RFC 7591 dynamic client registration at `POST /oauth/register`. When a client opens `/oauth/authorize`, the browser displays a 6-digit verification code (`ddd-ddd`, pending for 3 minutes) that the owner matches and approves in any connected Paseo client under **Waiting for approval**. Alternatively, generate a single-use 10-character approval code (`XXXXX-XXXXX`, 10-minute TTL) from **OAuth → Create approval code** and enter it on the browser sign-in page. Token exchange issues a non-expiring Bearer token with no refresh tokens. Revoke the sign-in to end access.
- **Default access** (`daemon.mcpServer.auth.defaultPermissions`): applies only when both `bearerTokens` and `oauth` are `false`, and starts empty (exposing no tools). Presented tokens are ignored in this mode, and tunnels cannot run while both switches are off.

When either `bearerTokens` or `oauth` is on, missing, unknown, or revoked tokens return `401` and never fall back to `defaultPermissions`. A daemon stores at most 200 credentials across Bearer tokens and OAuth sign-ins combined. Turning a switch off keeps its saved credentials so they work again if you re-enable that switch.

### Access presets

Tokens, OAuth approvals, and approval codes store explicit [daemon permissions](/docs/server/access-and-permissions) expanded at creation time, so updating a preset later never widens existing credentials.

| Preset      | Key           | Permissions granted                          | Tools exposed |
| ----------- | ------------- | -------------------------------------------- | ------------- |
| Read-only   | `read`        | `daemon.read`, `workspace.read`              | 14            |
| Orchestrate | `orchestrate` | Adds `workspace.write`                       | 27            |
| Full        | `full`        | Adds `workspace.manage`, `automation.manage` | 40            |

### Connect a client

1. Open **Settings → Host → MCP Server** and turn on **Enable MCP Server**.
2. Choose **Connect a client** and pick your app. When **Bearer tokens** is on for local apps, the guide creates a token and inserts it into the setup snippet.

Supported setup guides include:

- **Cloud clients (OAuth, require a tunnel or Custom URL):** Claude, ChatGPT, Poke, and Grok Bot.
- **Local clients (Bearer token or OAuth):** Claude Code, Codex, Cursor, OpenClaw, Hermes Agent, and Other MCP client.

For Claude Code with a Bearer token:

```bash
claude mcp add --transport http paseo http://127.0.0.1:6767/mcp --header 'Authorization: Bearer <token>'
```

For Codex, store the token in an environment variable so it stays out of `config.toml` (also add `PASEO_MCP_TOKEN` to your shell profile):

```bash
export PASEO_MCP_TOKEN='<token>'
codex mcp add paseo --url http://127.0.0.1:6767/mcp --bearer-token-env-var PASEO_MCP_TOKEN
```

## MCP gateway

The MCP gateway is an MCP server that drives agents on several daemons. It is not the Paseo daemon and runs no agents. It connects to each daemon as an ordinary client, the way the app or CLI does, so it works with any daemon you can reach with `--host`, including over the relay with a pairing URL. Run it on any machine, such as a small server that agents on other machines can reach.

Add the daemons it may reach. `add` connects once to pin each daemon's server ID:

```sh
paseo mcp host add 'https://app.paseo.sh/#offer=...' --label laptop
paseo mcp host add 'ssh://deploy@build-box' --label build-box
paseo mcp host ls
```

Connections are saved in `<home>/mcp-gateway.json` with mode `0600`. They are credentials: anyone who can read the file can reach those daemons with the authority of the connection.

A running gateway picks up hosts you add or remove without a restart. It rereads the file when a caller lists hosts or names a server ID it does not know, so the next `list_hosts` after `paseo mcp host add` shows the new host.

Every gateway tool but `list_hosts` takes a `serverId` from `list_hosts`; there is no default host. Besides the [tools](/docs/reference/mcp) agents get, the gateway serves what a remote caller would otherwise need a shell on the host for: git status, diffs, commits, pushes and pull requests through the checkout tools, and `list_directory` and `read_file`. Paths are absolute on the host. Tools that share a name with an agent tool behave like it, with these differences:

- `create_agent` needs an existing `workspaceId` and an explicit provider/model.
- The gateway delivers no finish notifications. Call `wait_for_agent`, which returns `timeout` while the agent is still working.
- `kill_agent` is not available; use `archive_agent`.
- `create_terminal` needs a `workspaceId`, and `send_terminal_keys` encodes keys for the default input mode.
- `create_schedule` takes either `provider` and `cwd` to start a new agent per run, or `agentId` to prompt an existing agent. Heartbeats are not available.

| Permission          | Tools                                                                                                                                                                                                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workspace.read`    | `list_projects`, `list_workspaces`, `list_workspace_scripts`, `list_agents`, `get_agent_status`, `get_agent_activity`, `wait_for_agent`, `list_pending_permissions`, `list_terminals`, `capture_terminal`, `get_checkout_status`, `get_checkout_diff`, `get_pull_request_status`, `list_directory`, `read_file`                        |
| `workspace.write`   | `create_agent`, `send_agent_prompt`, `update_agent`, `set_agent_mode`, `cancel_agent`, `archive_agent`, `respond_to_permission`, `start_workspace_script`, `stop_workspace_script`, `create_terminal`, `send_terminal_keys`, `kill_terminal`, `commit_changes`, `pull_changes`, `push_changes`, `switch_branch`, `create_pull_request` |
| `workspace.manage`  | `create_workspace`, `rename_workspace`, `archive_workspace`                                                                                                                                                                                                                                                                            |
| `automation.manage` | `create_schedule`, `update_schedule`, `list_schedules`, `inspect_schedule`, `schedule_logs`, `run_schedule_once`, `pause_schedule`, `resume_schedule`, `delete_schedule`                                                                                                                                                               |
| `daemon.read`       | `list_providers`, `list_models`, `list_profiles`, `inspect_provider`                                                                                                                                                                                                                                                                   |

`list_hosts` needs no permission. The permissions apply to HTTP callers; `paseo mcp serve` (stdio) gets every tool.

Each tool carries MCP annotations. Read tools are marked read-only, and tools that cancel, archive, kill or delete are marked destructive, so a client can approve reads automatically and ask before the rest.

The full tool list costs several thousand tokens of context. To serve fewer tools, list them with `paseo mcp serve --tools list_agents,create_agent` or in the URL, `https://<hostname>/mcp/agents?tools=list_agents,create_agent`. `list_hosts` is always included, and an unknown name is an error.

### Exec mode

`paseo mcp serve --mode exec`, or `?mode=exec` in the URL, serves every tool through one tool, `paseo`. Its definition costs a few hundred tokens instead of several thousand. The agent sends one command per call:

| Command  | Arguments                 | Result                                                     |
| -------- | ------------------------- | ---------------------------------------------------------- |
| `tools`  |                           | Every tool's name, title and effect                        |
| `search` | `query`                   | Tools whose name, title or description contains every word |
| `info`   | `tool`                    | The tool's description and JSON input schema               |
| `call`   | `tool`, `args`, `confirm` | The tool's result                                          |

A destructive tool runs only with `confirm: true`. Permissions, `hosts` and `?tools=` apply as in the default mode. Use exec mode with clients that load every tool definition up front. A client that loads tool schemas on demand, such as Claude Code, can keep the default mode and approve tools one by one.

### Serve agents on other machines

Remote agents reach the gateway over HTTP behind [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/). Access authenticates the caller. The gateway verifies the JWT Access attaches to each request and decides what the caller may do. Add an `http` section to `mcp-gateway.json`:

```json
{
  "hosts": [
    {
      "serverId": "<server ID>",
      "label": "laptop",
      "connection": "https://app.paseo.sh/#offer=..."
    }
  ],
  "http": {
    "listen": "127.0.0.1:6769",
    "cloudflareAccess": {
      "teamDomain": "example.cloudflareaccess.com",
      "aud": ["<Access application audience tag>"]
    },
    "principals": [
      { "email": "you@example.com", "permissions": ["workspace.read", "workspace.write"] },
      {
        "commonName": "<service token client ID>",
        "permissions": ["workspace.read"],
        "hosts": ["<server ID>"]
      }
    ]
  }
}
```

1. Create an Access application for the public hostname and copy its audience tag into `aud`.
2. Point the cloudflared ingress rule for that hostname at the `listen` address.
3. Run `paseo mcp daemon start` to keep the gateway running in the background, or `paseo mcp daemon run` to run it in the foreground. `paseo mcp daemon status` shows its listener and log, and `paseo mcp daemon stop` stops it. The log, `<home>/mcp-gateway.log`, rotates at 10 MB and keeps three files, like `daemon.log`. A home runs one HTTP gateway at a time.
4. Configure the remote agent's MCP server URL as `https://<hostname>/mcp/agents`.

The listener serves only `/mcp/agents` and rejects any request without a valid `Cf-Access-Jwt-Assertion` header. An identity Access lets through but `principals` does not list gets `403`. Restart the gateway (`paseo mcp daemon restart`) after changing the `http` section. A principal that names an unknown host or reaches no tool stops it from starting.

Each principal's `permissions` decide which tools it sees, following the table above, and `hosts` limits which daemons it reaches; omit `hosts` for every daemon. A host outside the list looks unknown to the caller. Each daemon also limits the gateway to the authority of its saved connection.

### Serve one local agent

`paseo mcp serve` serves the MCP client that launched it over stdin and stdout, with every tool on every host. Use it in an MCP client configuration on the gateway machine:

```json
{ "command": "paseo", "args": ["mcp", "serve"] }
```
