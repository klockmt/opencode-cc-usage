# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] - 2026-12-17

### Added

- `/claude-usage-footer` hides the usage footer, or brings it back. The
  choice is kept across restarts and open TUIs.
- README: install with one command, `opencode plugin add opencode-cc-usage`,
  and how to get new versions on their own (`@latest`).

### Changed

- The OpenTUI peer dependencies follow OpenCode's plugin API: 0.8.0 or later.

Tested on OpenCode 2.5.1 with Claude Code 2.1.340 (Claude Pro, Linux), in a
real TUI: `/claude-usage-footer` hid the footer, the footer stayed hidden
after a TUI restart with the command renamed to "Show…", and a second run
brought it back; both commands are in the palette. The footer turned the
theme's warning color at 88% and its error color at 92%.
`opencode plugin add opencode-cc-usage` installed the package and added it
to `cli.json` once, also when run twice. `src/tui.tsx` type-checks against
`@opencode/plugin` 2.5.0, and `npm test` passes.

Known issues: the reading changes only when a Claude Agent reply arrives;
the rate-limit field it reads is not a documented OpenCode API; whether an
already open TUI loads the plugin without `/reload` after
`opencode plugin add` is not tested.

## [0.1.0] - 2026-12-17

First release.

### Added

- Claude plan usage of the Claude Agent provider in the OpenCode prompt
  footer (`Claude 5h 40% · 7d 29%`), yellow from 75% and red from 90%.
- `/claude-usage` dialog: each window with its local reset time, extra usage
  status and the age of the reading.
- The latest reading is kept in OpenCode's plugin storage, across restarts
  and open TUIs.

Tested on OpenCode 2.5.0 with Claude Code 2.1.340 (Claude Pro, Linux): the
footer and `/claude-usage` in a real TUI, with the plugin loaded from a
folder, from the packed tarball, and installed by OpenCode from GitHub. The
reading came back after a TUI restart, and OpenCode's `/usage` was
unchanged. `npm test` covers parsing, levels, and the footer and dialog text.

Known issues: the reading changes only when a Claude Agent reply arrives;
the yellow and red footer colors have not been seen in a real TUI yet; the
rate-limit field it reads is not a documented OpenCode API.

[Unreleased]: https://github.com/klockmt/opencode-cc-usage/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/klockmt/opencode-cc-usage/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/klockmt/opencode-cc-usage/releases/tag/v0.1.0
