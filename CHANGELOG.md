# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-02

### Added
- Local-first service registry (SQLite via better-sqlite3) with add/list/get
- Health checks (HTTP GET, TCP connect, shell command) with timeout and pass/fail history
- Owner and why-held reason fields per service, with validation and migration for existing rows
- Next-action engine ranking failing health > missing owner > stale why-held into one recommended action
- CLI commands: add, list, check, status (with per-command usage hints and exit codes 0/1/2)
- Local web dashboard (plain HTML/JS served by Node) on a fixed default port 4173 (PORT env overrides)
- Core logic as a framework-free library package (`serviceledger`) with an exports map
- VS Code extension scaffold importing the core package (tree view, status bar, commands)
- End-to-end tests, CLI tests, health-check tests, next-action tests, store tests, web API tests
