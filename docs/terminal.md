# Terminals

Rules for the terminal worker, rendering and performance. Read this before changing anything under `packages/server/src/terminal/` or `packages/app/src/terminal/`.

## Terminals outlive the daemon

Every PTY lives in the terminal worker, so restarts, crashes and upgrades keep terminals running. Outside a connected daemon, only the reaper signals terminal processes. On Windows, a desktop stop still closes them, because a surviving worker would lock the install folder.

## Worker protocol

Bump `TERMINAL_WORKER_PROTOCOL_VERSION` when a request, response or event changes shape. Keep an adapter for the previous version so its worker can drain, and drop the adapter for the one before.

The frame format, `hello`/`helloAck`, the `listTerminals` info fields and `shutdown` never change. That lets any daemon close any worker.

## Rendering

xterm owns the grid. It decides which column each cell occupies, and font shaping never moves a cell. Cursor, selection, hit-testing and copy depend on that.

Daemon, native and web buffers must use the same character width table. A mismatch moves the cursor after a replay.

Android grapheme clusters follow the OS ICU version. We accept that to avoid bundling about 14 MB of ICU4J data.

Rows draw left to right in logical order, so Arabic letters join on the wrong side. Fixing it changes which column a character appears in, so decide that product behavior before you write code.

## Size, replay and input

- Only a `claim` (focus or direct interaction) transfers PTY size. An `update` from any other connection is ignored, so an idle phone cannot steal it.
- Do not resize the renderer during a replay. Apply the latest size after the replay and before live bytes.
- Input is dropped until the terminal reattaches. Queued input would run against a screen the user has not seen.
- Plugin sessions report queued IPC bytes as `bufferedAmount`, which feeds terminal backpressure.

## Performance

Terminal frames share the daemon's main event loop with all agent traffic. Add no per-chunk work there.

Measure before and after a change to the pipeline:

- Server: `npx tsx scripts/benchmark-terminal-latency.ts`. Baseline (2026-06): echo p50 about 2.3 ms, p95 about 3.3 ms.
- Browser: the `terminal-performance` and `terminal-keystroke-stress` specs in `packages/app/e2e/browser`, with `PASEO_TERMINAL_PERF_E2E=1`.
- Production: `eventLoopDelay` and `bufferedAmount` in the `ws_runtime_metrics` line of `daemon.log`.

For native rendering, use the scripts in `packages/app/e2e/mobile/terminal-rendering`. Focus the terminal first on iOS. In a debug build, the dev client's gear button covers some ruler cells and fails them.

## Agent hooks

Installing terminal agent hooks edits the user's real agent config, so it is opt-in. Hooks fail open, and uninstalling removes only Paseo's own entries.

## Program status

The worker tracks [OSC 7501](https://www.superlogical.com/rex/docs/build/program-status) program status (`terminal/activity/program-status.ts`). It needs no agent config, so it also works over SSH and in containers.

- libghostty-vt parses and validates OSC 7501 and never reports it as an unknown OSC: bind its `PROGRAM_STATUS` callback. It also answers Claude Code's `OSC 7501 ; ?` query, without which Claude Code reports nothing.
- Any `blocked` record is needs-input, then any `working` record is working, then any `done` or `error` record is finished, then idle. Idle after working is plain idle: a program reports unseen results as `done`.
- Claude Code reports idle when the user interrupts a turn, so an interrupt key leaves program status alone. It keeps working after Escape when it runs a queued prompt, and sends nothing new while its state stays the same.
- Working and blocked records end at the shell integration's OSC 633 `A`. Never use OSC 133 `A`: Claude Code emits it inside its own UI. RIS clears every record.
- A record's `msg` stays in the worker. Carrying it needs a worker protocol bump.
- A terminal with an `agentId` sends no terminal notifications and adds no workspace status. Its agent reports for it, and Claude Code keeps reporting working while a background shell runs after its turn.

## Agent session

The daemon looks up the Claude Code session in a terminal (`terminal/agent-session/claude.ts`) for "Copy resume command". It matches `<config dir>/sessions/<pid>.json` against the terminal program and its descendants after an activity change, a finished command, or adopting a terminal.

- The session file is internal to Claude Code. Anything unexpected reads as no session, never as an error.
- The outermost Claude process wins, so a Claude a tool starts inside another does not replace the one the user talks to.
- Claude Code can report status before it writes its session file, so a miss retries a few times.
- A Claude Code that inherits a parent session's variables acts as a child and writes no session file. Terminals drop `CLAUDE_PARENT_SESSION_ENV_KEYS` from the daemon's environment.
- Only terminals with an activity run `ps`. Windows is not supported.

## Known limits

- macOS can miss a HUP-ignoring child of a shell that exited before cleanup started.
- Linux never signals a job that cleared its environment (`env -i`). It reports the pid as unconfirmed.
- A shell keeps the activity URL it started with, even if the daemon's listen address changes.
- Terminals are not restored after a reboot.
- Shells measure width with the C library, so a line editor can disagree with the terminal on emoji and Indic conjuncts.
