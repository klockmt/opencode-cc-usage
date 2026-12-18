// Tests for src/usage.ts (src/tui.tsx needs OpenCode; it is checked in a real TUI).
// Run: npm test
import { existsSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

process.env.TZ = "UTC" // reset times and "today" are local: pin the zone so the test is repeatable

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const usageFile = join(root, "src/usage.ts")

let fails = 0
const ok = (name) => console.log(`ok    ${name}`)
const fail = (name, why = "") => { console.log(`FAIL  ${name}${why ? ": " + why : ""}`); fails++ }
const same = (name, got, want) => {
  const a = JSON.stringify(got), b = JSON.stringify(want)
  if (a === b) ok(name); else fail(name, `want ${b}, got ${a}`)
}

if (!existsSync(usageFile)) {
  fail("usage.ts exists", usageFile)
  console.log("1 test(s) failed")
  process.exit(1)
}
const usage = await import(pathToFileURL(usageFile).href)

// A step's `native` as OpenCode 2.5.0 stored it for a claude-agent reply (values from a real session).
const at = (iso) => Date.parse(iso)
const seconds = (iso) => at(iso) / 1000
const realNative = {
  rateLimit: {
    status: "allowed",
    resetsAt: seconds("2026-12-18T01:00:00Z"),
    rateLimitType: "five_hour",
    overageStatus: "rejected",
    overageDisabledReason: "org_level_disabled",
    isUsingOverage: false,
    unifiedWindows: {
      five_hour: { utilization: 0.4, resetsAt: seconds("2026-12-18T01:00:00Z"), status: "allowed" },
      seven_day: { utilization: 0.29, resetsAt: seconds("2026-12-19T02:00:00Z"), status: "allowed" },
    },
  },
}
const now = at("2026-12-17T22:44:00Z")
const withRateLimit = (patch) => ({ rateLimit: { ...realNative.rateLimit, ...patch } })
const windows = (pairs) => Object.fromEntries(pairs.map(([name, utilization, status = "allowed"]) =>
  [name, { utilization, resetsAt: seconds("2026-12-18T01:00:00Z"), status }]))

// readingFromNative: the trust boundary, data from the server
const reading = usage.readingFromNative(realNative, now)
same("real step: both windows read", reading?.windows, [
  { name: "five_hour", utilization: 0.4, resetsAt: seconds("2026-12-18T01:00:00Z"), rejected: false },
  { name: "seven_day", utilization: 0.29, resetsAt: seconds("2026-12-19T02:00:00Z"), rejected: false },
])
same("real step: extra usage off", reading?.extraUsage, "off")
same("real step: seen time kept", reading?.seenAt, now)
same("no native (other providers)", usage.readingFromNative(undefined, now), undefined)
same("native without rateLimit", usage.readingFromNative({ cache: 1 }, now), undefined)
same("rateLimit without unifiedWindows (older Claude Code)", usage.readingFromNative(withRateLimit({ unifiedWindows: undefined }), now), undefined)
const broken = { five_hour: { utilization: "40%", resetsAt: 1 }, seven_day: realNative.rateLimit.unifiedWindows.seven_day }
same("malformed window skipped", usage.readingFromNative(withRateLimit({ unifiedWindows: broken }), now)?.windows.map((w) => w.name), ["seven_day"])
same("only malformed windows: no reading", usage.readingFromNative(withRateLimit({ unifiedWindows: { five_hour: null } }), now), undefined)
same("extra usage in use", usage.readingFromNative(withRateLimit({ isUsingOverage: true }), now)?.extraUsage, "in use")
same("extra usage available", usage.readingFromNative(withRateLimit({ overageStatus: "allowed" }), now)?.extraUsage, "available")
same("rejected window flagged", usage.readingFromNative(withRateLimit({ unifiedWindows: windows([["five_hour", 1, "rejected"]]) }), now)?.windows[0].rejected, true)

// windowLevel / readingLevel: Claude Code's own meter turns warning at 75% and critical at 90%
const win = (utilization, extra = {}) => ({ name: "five_hour", utilization, resetsAt: seconds("2026-12-18T01:00:00Z"), rejected: false, ...extra })
same("74% is normal", usage.windowLevel(win(0.74), now), "normal")
same("75% is warning", usage.windowLevel(win(0.75), now), "warning")
same("90% is critical", usage.windowLevel(win(0.9), now), "critical")
same("rejected is critical", usage.windowLevel(win(0.5, { rejected: true }), now), "critical")
same("a window past its reset is normal", usage.windowLevel(win(0.95), at("2026-12-18T01:00:00Z")), "normal")
same("reading level is the worst window", usage.readingLevel({ windows: [win(0.1), win(0.8), win(0.2)] }, now), "warning")

// footerText
same("footer", usage.footerText(reading, now), "Claude 5h 40% · 7d 29%")
same("footer after the 5h reset", usage.footerText(reading, at("2026-12-18T01:30:00Z")), "Claude 5h – · 7d 29%")
same("unknown window keeps Claude's name", usage.footerText({ windows: [win(0.5, { name: "seven_day_cowork" })] }, now), "Claude seven_day_cowork 50%")

// formatReset / formatAge
same("reset within a day shows only the time", usage.formatReset(seconds("2026-12-17T23:15:00Z"), now), "23:15")
same("reset past midnight but within a day shows only the time", usage.formatReset(seconds("2026-12-18T01:00:00Z"), now), "01:00")
same("reset more than a day away shows the weekday", usage.formatReset(seconds("2026-12-19T02:00:00Z"), now), "Sat 02:00")
same("seen seconds ago", usage.formatAge(now - 20_000, now), "just now")
same("seen minutes ago", usage.formatAge(now - 3 * 60_000, now), "3 min ago")
same("seen hours ago", usage.formatAge(now - 5 * 3_600_000, now), "5 h ago")
same("seen days ago", usage.formatAge(now - 3 * 86_400_000, now), "3 days ago")

// dialogMessage
const message = usage.dialogMessage(reading, now + 3 * 60_000)
const lines = message.split("\n")
same("dialog: one line per window, then extra usage and age", lines.length, 4)
if (/^5h +40% used · resets 01:00$/.test(lines[0])) ok("dialog: 5h line"); else fail("dialog: 5h line", lines[0])
if (/^7d +29% used · resets Sat 02:00$/.test(lines[1])) ok("dialog: 7d line"); else fail("dialog: 7d line", lines[1])
if (/^Extra usage +off$/.test(lines[2])) ok("dialog: extra usage line"); else fail("dialog: extra usage line", lines[2])
if (lines[3].startsWith("Seen 3 min ago")) ok("dialog: age line"); else fail("dialog: age line", lines[3])
const afterReset = usage.dialogMessage(reading, at("2026-12-18T01:30:00Z")).split("\n")[0]
if (/^5h +reset at 01:00, no reply since$/.test(afterReset)) ok("dialog: window past its reset"); else fail("dialog: window past its reset", afterReset)
if (usage.dialogMessage(undefined, now).includes("No reading yet")) ok("dialog: no reading yet"); else fail("dialog: no reading yet")

// footer toggle (/claude-usage-footer)
same("toggle title while the footer shows", usage.footerToggleTitle(false), "Hide Claude usage in the footer")
same("toggle title while the footer is hidden", usage.footerToggleTitle(true), "Show Claude usage in the footer")
const hiddenMessage = usage.footerToggledMessage(true)
if (hiddenMessage.includes("/claude-usage-footer") && hiddenMessage.includes("/claude-usage ")) ok("hidden message says how to see usage and undo")
else fail("hidden message says how to see usage and undo", hiddenMessage)
same("shown message", usage.footerToggledMessage(false), "Claude usage is back in the footer.")

if (fails === 0) console.log("all tests passed")
else { console.log(`${fails} test(s) failed`); process.exit(1) }
