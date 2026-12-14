# TheBrain Thought Deduplicator

Duplicate thought detector and comparison tool for TheBrain 15.

## Features

- **Live local API mode** — Connect to a running TheBrain instance via local HTTP API
- **MSW demo mode** — Demo with mock data using Service Workers (no backend required)
- **4 discovery strategies** — Keyword, BFS (Breadth-First Search), Character Sweep, Batch Seed
- **Side-by-side comparison** — View duplicate thoughts with partial-data indicators
- **Merge workflow** — Review and merge duplicate thoughts with full control
- **Configuration persistence** — Pre-demo config is preserved across demo exit and reload

## Architecture

- `src/domain/` — Pure TypeScript domain logic (no React, no fetch, no DOM)
- `src/data/` — Typed TheBrain API client, navigation queue, MSW demo mocks
- `src/state/` — Zustand stores for configuration, scan results, and UI state
- `src/features/` — React feature components (scan, results, compare, config)
- `src/components/ui/` — shadcn/ui components

See [AGENTS.md](AGENTS.md) for layer rules and conventions.

## Prerequisites

- Node.js >= 24
- pnpm 10

## Commands

- `pnpm dev` — Start dev server (proxy /api → http://localhost:8001)
- `pnpm build` — Typecheck + production build
- `pnpm test` — Run vitest suite
- `pnpm lint` — Run ESLint
- `pnpm format` — Run Prettier

## License

This project is licensed under the GNU GPL-3.0-or-later. See [LICENSE](LICENSE) for details.

## Version History

- `v2.0.0` — React + TypeScript rewrite (current)
- `v1.0.0` — Legacy single-HTML version (archived)
