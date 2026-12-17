# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Claude plan usage of the Claude Agent provider in the OpenCode prompt
  footer (`Claude 5h 40% · 7d 29%`), yellow from 75% and red from 90%.
- `/claude-usage` dialog: each window with its local reset time, extra usage
  status and the age of the reading.
- The latest reading is kept in OpenCode's plugin storage, across restarts
  and open TUIs.
