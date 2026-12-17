// OpenCode TUI plugin: Claude plan usage in the prompt footer ("Claude 5h 40% · 7d 29%")
// and in /claude-usage. OpenCode's /usage shows only OpenCode Console limits, and Claude
// Code's /usage is not reachable through the claude-agent provider.
// The last reading is kept in the plugin's durable storage: it survives restarts and is
// shared by every open TUI. The logic lives in usage.ts (tested with node).
// Imports from @opencode/plugin are types only, so the package has no runtime dependency;
// OpenCode provides solid-js and OpenTUI.
import type { Context, Plugin } from "@opencode/plugin/tui"
import type { RGBA } from "@opentui/core"
import { Show, createSignal } from "solid-js"
import { dialogMessage, footerText, readingFromNative, readingLevel, type ClaudeUsageReading, type UsageLevel } from "./usage.ts"

type UsageStore = { last?: ClaudeUsageReading }

const CLOCK_TICK = 60_000 // footer and dialog ages move by the minute

function levelColor(theme: Context["theme"], level: UsageLevel): RGBA {
  if (level === "critical") return theme.text.feedback.error.base
  if (level === "warning") return theme.text.feedback.warning.base
  return theme.text.muted
}

function registerCommand(context: Context, last: () => ClaudeUsageReading | undefined): void {
  context.keymap.layer(() => ({
    mode: "global",
    commands: [
      {
        id: "cc-usage.show",
        title: "View Claude plan usage",
        group: "Agent",
        palette: true,
        slash: { name: "claude-usage" },
        run: () => context.ui.dialog.alert({ title: "Claude plan usage", message: dialogMessage(last(), Date.now()) }),
      },
    ],
  }))
}

export default {
  id: "opencode-cc-usage",
  setup(context: Context) {
    const [usage, setUsage] = context.storage.store<UsageStore>("usage", { initial: {} })
    const [now, setNow] = createSignal(Date.now())
    const clock = setInterval(() => setNow(Date.now()), CLOCK_TICK)
    const record = (native: unknown) => {
      const reading = readingFromNative(native, Date.now())
      if (!reading) return
      setUsage((draft) => { draft.last = reading }).catch((error: unknown) =>
        context.ui.toast.show({ variant: "error", title: "opencode-cc-usage", message: `Could not save the reading: ${String(error)}` }))
    }
    // step.failed too: a reply refused at the limit still reports the windows.
    const stops = [
      context.data.on("session.step.ended", (event) => record(event.data.native)),
      context.data.on("session.step.failed", (event) => record(event.data.native)),
    ]
    registerCommand(context, () => usage.last)
    context.ui.slot({
      append: "prompt.footer.status",
      render: () => (
        <Show when={usage.last}>
          {(reading) => <text fg={levelColor(context.theme, readingLevel(reading(), now()))}>{footerText(reading(), now())}</text>}
        </Show>
      ),
    })
    return () => {
      clearInterval(clock)
      for (const stop of stops) stop()
    }
  },
} satisfies Plugin.Definition
