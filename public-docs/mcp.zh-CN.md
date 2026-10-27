---
title: MCP 服务器
description: 配置内置 Paseo Agent 工具、Provider 工具策略，以及支持 Bearer 令牌、OAuth 2.1 和隔离隧道的外部 HTTP MCP 服务器。
nav: MCP 服务器
---

# MCP 服务器 {#mcp-server}

Paseo 通过两个入口提供自动化能力：面向 Paseo 内部 Agent 的内置 Paseo 工具，以及面向外部客户端的可选 HTTP MCP 服务器。在 [MCP 工具参考](/docs/reference/mcp)中可查阅每个工具的名称、作用域、参数和权限要求。

## 内置 Paseo 工具 {#built-in-paseo-tools}

由 Paseo 启动的 Agent 默认自动获得内置 Paseo 工具目录（`daemon.tools.enabled: true`）。该目录包含分布在四个工具组中的 71 个内置工具，以及已安装插件注册的工具。

| 设置                                 | 默认值  | 包含的工具                                                                                                        |
| ------------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------- |
| `daemon.tools.enabled`               | `true`  | Paseo 启动的 Agent 中内置 Paseo 工具和插件工具的总开关。                                                          |
| `daemon.tools.groups.orchestration`  | `true`  | 主机、Provider、配置、[工作区](/docs/reference/mcp#workspaces)、[Agent](/docs/reference/mcp#agents)、脚本和终端。 |
| `daemon.tools.groups.schedules`      | `true`  | [定时任务与 heartbeat](/docs/reference/mcp#schedules-and-heartbeats)。                                            |
| `daemon.tools.groups.changeRequests` | `true`  | Pull Request 和 Merge Request 监听。                                                                              |
| `daemon.tools.groups.browser`        | `false` | [浏览器工具](/docs/reference/mcp#browser-tools)（需开启[浏览器自动化](/docs/browser)）。                          |

你可以在 **设置 → 主机 → 工具与提示词** 中的 **启用工具** 下管理这些开关，或在 [`config.json`](/docs/reference/configuration#configjson) 的 `daemon.tools` 下配置。如果未配置 `daemon.tools`，Paseo 会回退读取旧的 `daemon.mcp.injectIntoAgents` 和 `daemon.browserTools.enabled` 设置。修改工具设置后，请启动新的 Agent 或重新加载已有 Agent。

对于 Claude、Pi、OpenCode 和 Oh My Pi，Paseo 在进程内以原生方式提供内置工具。其他 Provider 通过 daemon 的内部 HTTP 端点（`/_internal/mcp/agents`）连接，并使用每个 Agent 独立的 256 位能力令牌进行身份验证。由于 Claude 通过 Claude Agent SDK 在进程内接收内置工具，旧版 Claude Code 二进制文件无需额外配置即可使用内置工具。由 Paseo 注入的外部 HTTP 或 stdio MCP 服务器（例如自定义或插件 MCP 服务器）要求 Claude Code `2.1.326` 或更高版本；在旧版二进制文件上，Paseo 会在会话中发出警告并跳过这些外部服务器，同时保持内置工具和 `.mcp.json` 正常可用。

工作区决定工作在哪里执行，父子关系决定工作归谁所有：

- Agent 不带 `workspaceId` 调用 `create_agent` 时，会在自身所在的工作区中启动一个子 Agent。
- 传入 `workspaceId` 会把子 Agent 放到指定工作区，同时保留它与父 Agent 的归属关系。
- 外部 MCP 调用方省略 `workspaceId` 时，会创建一个新的本地工作区。

## 按 Provider 限制 Paseo 工具 {#limit-paseo-tools-by-provider}

当不同的 Provider 配置需要获得不同的内置工具子集时，使用 `agents.providers.<id>.paseoTools`。保持 `daemon.tools.enabled` 为 `true`，然后在你启动所用的确切 Provider ID 上配置 `paseoTools`：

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

编辑 [`config.json`](/docs/reference/configuration#configjson) 后运行 `paseo reload`，然后启动新的 Agent 或重新加载已有 Agent。正在运行的会话保留其启动时收到的工具目录。

- 省略 `paseoTools` 会公开全部已启用的工具目录。
- 设置 `enabled: false` 会为该 Provider ID 移除内置 Paseo 工具。
- 在 `disabledTools` 中列出确切的工具 ID 只会隐藏这些工具。
- 自定义 Provider 定义不会通过 `extends` 继承 `paseoTools`。请为每个自定义 Provider ID 单独配置。
- 浏览器工具仍然需要开启 `daemon.tools.groups.browser: true` 并连接一个浏览器主机。仅用于语音的 `speak` 工具不受此策略控制。

这项设置仅限制呈现给 Agent 的工具目录。对于可以通过 shell 访问主机的 Agent，它不是安全边界。

## 外部 MCP 服务器 {#external-mcp-server}

外部 MCP 服务器通过无状态 JSON-RPC HTTP 公开 Paseo 的顶层工具，让 Paseo 之外的客户端（例如 Claude、ChatGPT、Claude Code、Codex、Cursor 或自定义脚本）能够读取状态并编排 Agent。它默认关闭（`daemon.mcpServer.enabled: false`）。

启用后，服务器在 daemon 的 HTTP 地址上挂载 `POST /mcp`（默认为 `http://127.0.0.1:6767/mcp`；在 daemon 端口上，`/mcp/agents` 作为 `/mcp` 的别名兼容旧客户端配置）。非 `POST` 请求返回 `405`。即使关闭了身份验证，携带浏览器 `Origin` 请求头的 `/mcp` 请求也会返回 `403`，防止网页调用该端点。

外部服务器最多公开 40 个顶层工具，并严格按调用方权限过滤。它不受 `daemon.tools.enabled` 影响，且永远不会公开仅限 Agent 使用的工具（例如 `browser_*`、heartbeat、持久 Agent 订阅、`speak` 和插件工具）。

外部服务器没有 CLI 命令。`paseo mcp` 运行的是独立的 [MCP 网关](#mcp-gateway)。请在 **设置 → 主机 → MCP 服务器** 中配置外部服务器，或编辑 [`config.json`](/docs/reference/configuration#configjson) 中的 `daemon.mcpServer` 并运行 `paseo reload`。

### 隔离临时隧道与自定义 URL {#isolated-ephemeral-tunnel-and-custom-url}

**设置 → 主机 → MCP 服务器** 的 **URL** 下显示的所有有效地址都会同时生效：

- **本机与网络地址**：直接监听在 daemon 的 `daemon.listen` 地址上。
- **隧道**：选择 **添加隧道** 并选择隧道提供方，即可为云端客户端公开 HTTPS URL。启用隧道前必须开启 **Bearer 令牌** 或 **OAuth**。Paseo 会在 `127.0.0.1:0`（系统分配的临时端口）上启动一个独立的本地回环 HTTP 服务器，仅公开 `/mcp` 和 OAuth 路由。其他所有路径都返回 `404`，因此 Web UI、`/ws`、`/api/*` 和 `/_internal/*` 永远不会通过隧道暴露。临时隧道重启后会更换地址，云端客户端需要重新连接。
- **自定义 URL**：通过自有反向代理转发时，配置 `daemon.mcpServer.publicUrl`（必须使用 `https`，回环地址允许 `http`）。请将代理主机名添加到 `config.json` 的 `daemon.hostnames` 中，以便通过 DNS 重绑定校验。

### 身份验证 {#authentication}

`daemon.mcpServer.auth` 提供两个独立的身份验证开关：

- **Bearer 令牌**（`daemon.mcpServer.auth.bearerTokens`，默认 `true`）：客户端发送 `Authorization: Bearer <token>`。令牌格式为 `pmcp_...`，仅在创建时显示一次，并在 `$PASEO_HOME/paseo.db` 中仅以 SHA-256 哈希保存。撤销令牌会在下一次请求时立即终止访问。
- **支持 PKCE（`S256`）的 OAuth 2.1**（`daemon.mcpServer.auth.oauth`，默认 `false`）：在 `/.well-known/oauth-protected-resource` 和 `/.well-known/oauth-authorization-server` 提供发现元数据，并在 `POST /oauth/register` 提供无状态 RFC 7591 动态客户端注册。客户端打开 `/oauth/authorize` 后，浏览器会显示一个 6 位验证码（`ddd-ddd`，有效期 3 分钟），主机所有者可在任意已连接的 Paseo 客户端的 **等待批准** 中核对并批准。也可以从 **OAuth → 创建批准码** 生成一次性 10 位批准码（`XXXXX-XXXXX`，有效期 10 分钟），直接在浏览器登录页输入。令牌交换后签发不过期的 Bearer 令牌（不使用刷新令牌；撤销该登录即可终止访问）。
- **默认访问权限**（`daemon.mcpServer.auth.defaultPermissions`）：仅在 `bearerTokens` 和 `oauth` 都为 `false` 时生效，初始为空（不公开任何工具）。在此模式下，客户端发送的令牌会被忽略，且两者都关闭时无法运行隧道。

只要开启了 `bearerTokens` 或 `oauth` 中的任意一项，缺失、未知或已撤销的令牌都会返回 `401`，绝不会回退到 `defaultPermissions`。每台 daemon 最多同时保存 200 条凭证（Bearer 令牌与 OAuth 登录合计）。关闭某个开关时已保存的凭证会被保留，重新开启后可恢复生效。

### 访问权限预设 {#access-presets}

令牌、OAuth 批准记录和批准码在创建时都会展开为明确的 [daemon 权限](/docs/server/access-and-permissions)并保存，因此后续调整预设不会扩大既有凭证的权限。

| 预设 | 键名          | 授予的权限                                   | 公开工具数 |
| ---- | ------------- | -------------------------------------------- | ---------- |
| 只读 | `read`        | `daemon.read`、`workspace.read`              | 14         |
| 编排 | `orchestrate` | 追加 `workspace.write`                       | 27         |
| 完全 | `full`        | 追加 `workspace.manage`、`automation.manage` | 40         |

### 连接客户端 {#connect-a-client}

1. 打开 **设置 → 主机 → MCP 服务器**，开启 **启用 MCP 服务器**。
2. 选择 **连接客户端** 并选择你的应用。为本地应用开启 **Bearer 令牌** 时，指南会创建一个令牌并自动填入配置片段。

内置设置指南支持以下客户端：

- **云端客户端（OAuth，需要隧道或自定义 URL）**：Claude、ChatGPT、Poke 和 Grok Bot。
- **本地客户端（Bearer 令牌或 OAuth）**：Claude Code、Codex、Cursor、OpenClaw、Hermes Agent 和其他 MCP 客户端。

使用 Bearer 令牌连接 Claude Code：

```bash
claude mcp add --transport http paseo http://127.0.0.1:6767/mcp --header 'Authorization: Bearer <token>'
```

对于 Codex，请把令牌保存在环境变量中，避免写入 `config.toml`（同时将 `PASEO_MCP_TOKEN` 添加到你的 shell 配置文件中）：

```bash
export PASEO_MCP_TOKEN='<token>'
codex mcp add paseo --url http://127.0.0.1:6767/mcp --bearer-token-env-var PASEO_MCP_TOKEN
```

## MCP 网关 {#mcp-gateway}

MCP 网关是一个可以驱动多个 daemon 上 Agent 的 MCP 服务器。它不是 Paseo daemon，也不运行 Agent。它像应用或 CLI 一样，以普通客户端的身份连接每个 daemon，因此任何能用 `--host` 访问的 daemon 都可以使用，包括通过配对 URL 经由中继连接的 daemon。它可以运行在任何机器上，例如一台其他机器上的 Agent 能够访问的小型服务器。

添加它可以访问的 daemon。`add` 会连接一次，以固定每个 daemon 的 server ID：

```sh
paseo mcp host add 'https://app.paseo.sh/#offer=...' --label laptop
paseo mcp host add 'ssh://deploy@build-box' --label build-box
paseo mcp host ls
```

连接保存在 `<home>/mcp-gateway.json` 中，权限为 `0600`。这些连接就是凭据：任何能读取该文件的人，都能以该连接的权限访问对应的 daemon。

正在运行的网关无需重启即可识别新增或移除的主机。当调用方列出主机，或指定了网关不认识的 server ID 时，网关会重新读取该文件，因此执行 `paseo mcp host add` 后，下一次 `list_hosts` 就会显示新主机。

除 `list_hosts` 外，每个网关工具都需要来自 `list_hosts` 的 `serverId`，没有默认主机。除了提供给 Agent 的[工具](/docs/reference/mcp)，网关还提供远程调用方原本需要在主机上使用 shell 才能完成的操作：通过 checkout 工具查看 git 状态和差异、提交、推送和创建 Pull Request，以及 `list_directory` 和 `read_file`。路径是主机上的绝对路径。与 Agent 工具同名的工具行为相同，区别如下：

- `create_agent` 需要已有的 `workspaceId` 和明确的 provider/model。
- 网关不发送完成通知。请调用 `wait_for_agent`，Agent 仍在工作时它会返回 `timeout`。
- 不提供 `kill_agent`；请使用 `archive_agent`。
- `create_terminal` 需要 `workspaceId`，`send_terminal_keys` 按默认输入模式编码按键。
- `create_schedule` 接受 `provider` 和 `cwd`（每次运行启动一个新 Agent），或者 `agentId`（向已有 Agent 发送提示）。不提供 heartbeat。

| 权限                | 工具                                                                                                                                                                                                                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workspace.read`    | `list_projects`、`list_workspaces`、`list_workspace_scripts`、`list_agents`、`get_agent_status`、`get_agent_activity`、`wait_for_agent`、`list_pending_permissions`、`list_terminals`、`capture_terminal`、`get_checkout_status`、`get_checkout_diff`、`get_pull_request_status`、`list_directory`、`read_file`                        |
| `workspace.write`   | `create_agent`、`send_agent_prompt`、`update_agent`、`set_agent_mode`、`cancel_agent`、`archive_agent`、`respond_to_permission`、`start_workspace_script`、`stop_workspace_script`、`create_terminal`、`send_terminal_keys`、`kill_terminal`、`commit_changes`、`pull_changes`、`push_changes`、`switch_branch`、`create_pull_request` |
| `workspace.manage`  | `create_workspace`、`rename_workspace`、`archive_workspace`                                                                                                                                                                                                                                                                            |
| `automation.manage` | `create_schedule`、`update_schedule`、`list_schedules`、`inspect_schedule`、`schedule_logs`、`run_schedule_once`、`pause_schedule`、`resume_schedule`、`delete_schedule`                                                                                                                                                               |
| `daemon.read`       | `list_providers`、`list_models`、`list_profiles`、`inspect_provider`                                                                                                                                                                                                                                                                   |

`list_hosts` 不需要任何权限。这些权限适用于 HTTP 调用方；`paseo mcp serve`（stdio）可以使用全部工具。

每个工具都带有 MCP annotation。读取类工具标记为只读，取消、归档、终止或删除类工具标记为破坏性，因此客户端可以自动批准读取操作，并在其他操作前询问。

完整的工具列表会占用数千个 token 的上下文。如果只想提供部分工具，可以用 `paseo mcp serve --tools list_agents,create_agent` 指定，或在 URL 中写成 `https://<hostname>/mcp/agents?tools=list_agents,create_agent`。`list_hosts` 总会包含在内，未知的名称会报错。

### Exec 模式 {#exec-mode}

`paseo mcp serve --mode exec`，或在 URL 中写 `?mode=exec`，会通过一个名为 `paseo` 的工具提供全部工具。它的定义只占几百个 token，而不是几千个。Agent 每次调用发送一条命令：

| 命令     | 参数                      | 结果                                   |
| -------- | ------------------------- | -------------------------------------- |
| `tools`  |                           | 所有工具的名称、标题和作用             |
| `search` | `query`                   | 名称、标题或描述中包含所有关键词的工具 |
| `info`   | `tool`                    | 该工具的描述和 JSON 输入 schema        |
| `call`   | `tool`、`args`、`confirm` | 该工具的结果                           |

破坏性工具只有在 `confirm: true` 时才会运行。权限、`hosts` 和 `?tools=` 的作用与默认模式相同。对于一开始就加载全部工具定义的客户端，请使用 exec 模式。按需加载工具 schema 的客户端（例如 Claude Code）可以保留默认模式，逐个批准工具。

### 为其他机器上的 Agent 提供服务 {#serve-agents-on-other-machines}

远程 Agent 通过 [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/) 后面的 HTTP 访问网关。Access 负责认证调用方。网关验证 Access 附加到每个请求上的 JWT，并决定调用方可以做什么。在 `mcp-gateway.json` 中添加 `http` 部分：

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

1. 为公开主机名创建一个 Access 应用，并把它的 audience tag 复制到 `aud`。
2. 把该主机名的 cloudflared ingress 规则指向 `listen` 地址。
3. 运行 `paseo mcp daemon start` 让网关在后台持续运行，或运行 `paseo mcp daemon run` 在前台运行。`paseo mcp daemon status` 显示它的监听地址和日志，`paseo mcp daemon stop` 停止它。日志 `<home>/mcp-gateway.log` 与 `daemon.log` 一样，在 10 MB 时轮转并保留三个文件。一个 home 同时只运行一个 HTTP 网关。
4. 把远程 Agent 的 MCP 服务器 URL 配置为 `https://<hostname>/mcp/agents`。

监听器只提供 `/mcp/agents`，并拒绝任何没有有效 `Cf-Access-Jwt-Assertion` 请求头的请求。Access 放行但 `principals` 中没有列出的身份会得到 `403`。修改 `http` 部分后请重启网关（`paseo mcp daemon restart`）。如果某个 principal 指定了未知主机，或者无法使用任何工具，网关将无法启动。

每个 principal 的 `permissions` 按上表决定它能看到哪些工具，`hosts` 限制它能访问哪些 daemon；省略 `hosts` 表示可以访问所有 daemon。不在列表中的主机对调用方来说就像不存在一样。每个 daemon 也会把网关限制在其已保存连接的权限范围内。

### 为一个本地 Agent 提供服务 {#serve-one-local-agent}

`paseo mcp serve` 通过 stdin 和 stdout 为启动它的 MCP 客户端提供服务，可以在所有主机上使用全部工具。在网关所在机器的 MCP 客户端配置中这样使用：

```json
{ "command": "paseo", "args": ["mcp", "serve"] }
```
