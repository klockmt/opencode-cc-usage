// OpenCode TUI plugin: Claude plan usage in the prompt footer ("Claude 5h 40% · 7d 29%")
// and in /claude-usage. OpenCode's /usage shows only OpenCode Console limits, and Claude
// Code's /usage is not reachable through the claude-agent provider.
// The last reading and the footer choice (/claude-usage-footer) are kept in the plugin's
// durable storage: they survive restarts and are shared by every open TUI.
// The logic lives in usage.ts (tested with node).
// Imports from @opencode/plugin are types only, so the package has no runtime dependency;
// OpenCode provides solid-js and OpenTUI.
import type { Plugin } from "@opencode/plugin/tui"
import type { Context, KeymapCommand } from "@opencode/plugin/tui/context"
import type { RGBA } from "@opentui/core"
import { Show, createSignal, type Accessor } from "solid-js"
import {
  dialogMessage,
  footerText,
  footerToggleTitle,
  footerToggledMessage,
  readingFromNative,
  readingLevel,
  type ClaudeUsageReading,
  type UsageLevel,
} from "./usage.ts"

type UsageStore = { last?: ClaudeUsageReading; footerHidden?: boolean }
type SaveUsage = (mutation: (draft: UsageStore) => void) => Promise<boolean> // false: not saved

const CLOCK_TICK = 60_000 // footer and dialog ages move by the minute

function levelColor(theme: Context["theme"], level: UsageLevel): RGBA {
  if (level === "critical") return theme.text.feedback.error.base
  if (level === "warning") return theme.text.feedback.warning.base
  return theme.text.muted
}

// step.failed too: a reply refused at the limit still reports the windows.
function listenForReadings(context: Context, save: SaveUsage): () => void {
  const record = (native: unknown) => {
    const reading = readingFromNative(native, Date.now())
    if (reading) void save((draft) => { draft.last = reading })
  }
  const stops = [
    context.data.on("session.step.ended", (event) => record(event.data.native)),
    context.data.on("session.step.failed", (event) => record(event.data.native)),
  ]
  return () => { for (const stop of stops) stop() }
}

function showCommand(context: Context, usage: UsageStore): KeymapCommand {
  return {
    id: "cc-usage.show",
    title: "View Claude plan usage",
    group: "Agent",
    palette: true,
    slash: { name: "claude-usage" },
    run: () => context.ui.dialog.alert({ title: "Claude plan usage", message: dialogMessage(usage.last, Date.now()) }),
  }
}

function footerCommand(context: Context, usage: UsageStore, save: SaveUsage): KeymapCommand {
  return {
    id: "cc-usage.footer.toggle",
    title: footerToggleTitle(usage.footerHidden === true),
    group: "Agent",
    palette: true,
    slash: { name: "claude-usage-footer" },
    run: async () => {
      const hidden = usage.footerHidden !== true
      if (await save((draft) => { draft.footerHidden = hidden })) context.ui.toast.show({ message: footerToggledMessage(hidden) })
    },
  }
}

function showFooter(context: Context, usage: UsageStore, now: Accessor<number>): void {
  context.ui.slot({
    append: "prompt.footer.status",
    render: () => (
      <Show when={!usage.footerHidden && usage.last}>
        {(reading) => <text fg={levelColor(context.theme, readingLevel(reading(), now()))}>{footerText(reading(), now())}</text>}
      </Show>
    ),
  })
}

export default {
  id: "opencode-cc-usage",
  setup(context: Context) {
    const [usage, setUsage] = context.storage.store<UsageStore>("usage", { initial: {} })
    const save: SaveUsage = (mutation) => setUsage(mutation).then(() => true, (error: unknown) => {
      context.ui.toast.show({ variant: "error", title: "opencode-cc-usage", message: `Could not save: ${String(error)}` })
      return false
    })
    const [now, setNow] = createSignal(Date.now())
    const clock = setInterval(() => setNow(Date.now()), CLOCK_TICK)
    const stopListening = listenForReadings(context, save)
    context.keymap.layer(() => ({ mode: "global", commands: [showCommand(context, usage), footerCommand(context, usage, save)] }))
    showFooter(context, usage, now)
    return () => {
      clearInterval(clock)
      stopListening()
    }
  },
} satisfies Plugin.Definition
