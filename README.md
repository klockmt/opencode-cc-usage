# opencode-cc-usage

Your Claude plan usage in the [OpenCode](https://opencode.ai) prompt footer,
for the Claude Agent provider. No token, no network.

```text
Claude 5h 40% · 7d 29%
```

OpenCode's `/usage` shows only OpenCode Console limits, and Claude Code's own
`/usage` is not available through the Claude Agent provider. This plugin fills
the gap with the numbers Claude Code already sends.

## What it shows

- **Footer:** the 5-hour and weekly windows, muted below 75%, yellow from
  75%, red from 90% or when a window is blocked (the thresholds Claude Code's
  own meter uses). Per-model weekly windows show up too when your plan
  reports them.
- **`/claude-usage`** (also in the command palette): each window with its
  reset time in your time zone, whether extra usage is on, and how long ago
  the reading arrived.

```text
Claude plan usage
5h           40% used · resets 22:00
7d           29% used · resets Fri 23:00
Extra usage  off
Seen 3 min ago, with the last Claude Agent reply.
```

- **`/claude-usage-footer`** (also in the command palette): hides the footer,
  or brings it back. The choice is kept across restarts; `/claude-usage`
  works either way.

## Install

```sh
opencode plugin add opencode-cc-usage
```

This installs the package and adds it to `~/.config/opencode/cli.json`. Open
OpenCode, or run `/reload` in one that is already open. The footer appears
after the next Claude Agent reply.

The package stays on the version it installed; `opencode plugin update`
updates it. To get new versions on their own, add `opencode-cc-usage@latest`
instead: OpenCode then checks on startup and every 24 hours.

To add it by hand, list it in `~/.config/opencode/cli.json` (TUI plugins go
there, not in `opencode.json`):

```json
{
  "plugins": ["opencode-cc-usage"]
}
```

## How it works

With every reply, Claude Code reports your plan's rate-limit windows, and
OpenCode's Claude Agent provider stores them with the reply. Nothing in
OpenCode shows them. The plugin listens for finished replies, keeps the latest
reading in OpenCode's plugin storage (it survives restarts and is shared by
every open TUI) and draws it.

It reads no credentials and makes no requests, unlike plugins that call
Anthropic's undocumented usage endpoint with your Claude Code token.

## Limits

- **Updates only when Claude Agent replies.** Usage spent elsewhere (Claude
  Code in a terminal, claude.ai) appears with the next reply. After a window
  resets, it shows `–` until then.
- **Claude Agent only.** Other providers carry no plan usage.
- **Undocumented data.** The rate-limit field (`native.rateLimit`) is not a
  documented OpenCode API and may change in a future release. Tested with
  OpenCode 2.5.0 and 2.5.1, and Claude Code 2.1.340.

## Requirements

- OpenCode 2.5.0 or later (V2 plugins).
- The [Claude Agent](https://opencode.ai/docs/claude-agent) provider, with
  Claude Code signed in to a Claude subscription.

## Development

```sh
npm test   # Node 23.6 or later (runs the TypeScript directly)
```

`src/usage.ts` holds the logic and is covered by the tests; `src/tui.tsx`
wires it into OpenCode and is checked in a real TUI.

## License

[MIT](LICENSE). Not affiliated with Anthropic or OpenCode.
