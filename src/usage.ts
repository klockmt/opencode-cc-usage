// Claude plan usage (5-hour and weekly windows) for the opencode-cc-usage TUI plugin.
// Claude Code reports it with each reply (its rate_limit_event); OpenCode's claude-agent
// provider keeps it in the step's `native.rateLimit`, but no OpenCode view shows it.
// Only what the step already carries is read: no token, no network.
// Pure functions: the clock comes in as `now` (epoch ms).

export type UsageWindow = {
  readonly name: string // Claude Code's key: five_hour, seven_day, ...
  readonly utilization: number // 0..1
  readonly resetsAt: number // epoch seconds
  readonly rejected: boolean
}
export type ExtraUsage = "in use" | "available" | "off"
export type ClaudeUsageReading = {
  readonly windows: readonly UsageWindow[]
  readonly extraUsage: ExtraUsage
  readonly seenAt: number // epoch ms
}
export type UsageLevel = "normal" | "warning" | "critical"

// Claude Code's own usage meter turns warning at 75% and critical at 90%.
const WARNING = 0.75
const CRITICAL = 0.9
const LEVELS: readonly UsageLevel[] = ["normal", "warning", "critical"]
const WINDOW_LABELS: Readonly<Record<string, string>> = {
  five_hour: "5h",
  seven_day: "7d",
  seven_day_opus: "7d Opus",
  seven_day_sonnet: "7d Sonnet",
}
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function windowFrom(name: string, value: unknown): UsageWindow | undefined {
  if (!isRecord(value)) return undefined
  const { utilization, resetsAt, status } = value
  if (typeof utilization !== "number" || typeof resetsAt !== "number") return undefined
  return { name, utilization, resetsAt, rejected: status === "rejected" }
}

function extraUsageFrom(rateLimit: Record<string, unknown>): ExtraUsage {
  if (rateLimit.isUsingOverage === true) return "in use"
  const status = rateLimit.overageStatus
  return status === "allowed" || status === "allowed_warning" ? "available" : "off"
}

/**
 * The usage Claude Code attached to an OpenCode step, or undefined when the step has none
 * (other providers, or a Claude Code too old to send `unifiedWindows`).
 * Example: readingFromNative(event.data.native, Date.now())
 */
export function readingFromNative(native: unknown, seenAt: number): ClaudeUsageReading | undefined {
  if (!isRecord(native)) return undefined
  const rateLimit = native.rateLimit
  if (!isRecord(rateLimit) || !isRecord(rateLimit.unifiedWindows)) return undefined
  const windows = Object.entries(rateLimit.unifiedWindows).flatMap(([name, value]) => windowFrom(name, value) ?? [])
  if (windows.length === 0) return undefined
  return { windows, extraUsage: extraUsageFrom(rateLimit), seenAt }
}

// Past its reset, a window's last reading no longer holds: the next reply brings the new one.
function hasReset(window: UsageWindow, now: number): boolean {
  return now >= window.resetsAt * 1000
}

export function windowLevel(window: UsageWindow, now: number): UsageLevel {
  if (hasReset(window, now)) return "normal"
  if (window.rejected || window.utilization >= CRITICAL) return "critical"
  return window.utilization >= WARNING ? "warning" : "normal"
}

export function readingLevel(reading: Pick<ClaudeUsageReading, "windows">, now: number): UsageLevel {
  const worst = Math.max(0, ...reading.windows.map((window) => LEVELS.indexOf(windowLevel(window, now))))
  return LEVELS[worst]
}

function windowLabel(window: UsageWindow): string {
  return WINDOW_LABELS[window.name] ?? window.name
}

function percentText(window: UsageWindow, now: number): string {
  return hasReset(window, now) ? "–" : `${Math.round(window.utilization * 100)}%`
}

/** Example: footerText(reading, Date.now()) → "Claude 5h 40% · 7d 29%" */
export function footerText(reading: Pick<ClaudeUsageReading, "windows">, now: number): string {
  const parts = reading.windows.map((window) => `${windowLabel(window)} ${percentText(window, now)}`)
  return `Claude ${parts.join(" · ")}`
}

// en-GB: 24-hour clock and English weekdays, whatever the system locale.
export function formatReset(resetsAt: number, now: number): string {
  const when = new Date(resetsAt * 1000)
  const time = when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  if (when.getTime() - now < DAY) return time
  return `${when.toLocaleDateString("en-GB", { weekday: "short" })} ${time}`
}

export function formatAge(seenAt: number, now: number): string {
  const age = now - seenAt
  if (age < MINUTE) return "just now"
  if (age < HOUR) return `${Math.floor(age / MINUTE)} min ago`
  if (age < 2 * DAY) return `${Math.floor(age / HOUR)} h ago`
  return `${Math.floor(age / DAY)} days ago`
}

function windowLine(window: UsageWindow, now: number, width: number): string {
  const label = windowLabel(window).padEnd(width)
  const reset = formatReset(window.resetsAt, now)
  if (hasReset(window, now)) return `${label}reset at ${reset}, no reply since`
  return `${label}${percentText(window, now)} used · resets ${reset}`
}

/** The /claude-usage-footer command title. Example: footerToggleTitle(store.footerHidden === true) */
export function footerToggleTitle(footerHidden: boolean): string {
  return footerHidden ? "Show Claude usage in the footer" : "Hide Claude usage in the footer"
}

/** The toast after /claude-usage-footer, given the new state. */
export function footerToggledMessage(footerHidden: boolean): string {
  if (!footerHidden) return "Claude usage is back in the footer."
  return "Footer hidden. /claude-usage still shows the usage; /claude-usage-footer brings the footer back."
}

/** The /claude-usage dialog text. Example: dialogMessage(store.last, Date.now()) */
export function dialogMessage(reading: ClaudeUsageReading | undefined, now: number): string {
  if (!reading) {
    return "No reading yet. Claude Code reports plan usage with its replies: send a message with a Claude Agent model, then open this again."
  }
  const width = Math.max("Extra usage".length, ...reading.windows.map((window) => windowLabel(window).length)) + 2
  return [
    ...reading.windows.map((window) => windowLine(window, now, width)),
    `${"Extra usage".padEnd(width)}${reading.extraUsage}`,
    `Seen ${formatAge(reading.seenAt, now)}, with the last Claude Agent reply.`,
  ].join("\n")
}
