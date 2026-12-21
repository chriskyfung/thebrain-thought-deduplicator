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

- `pnpm dev` — Dev server: proxies /api to THEBRAIN_PROXY_TARGET (default localhost:11522)
- `pnpm build` — Typecheck + production build
- `ANALYZE=true pnpm build` — Production build with bundle stats (`dist/stats.html`)
- `pnpm start` — Serve dist/ locally with the same /api proxy (run build first)
- `pnpm preview` — Same proxy via Vite preview
- `pnpm test` — Run vitest suite
- `pnpm lint` — Run ESLint
- `pnpm format` — Run Prettier

## Local API endpoint

The app talks to TheBrain 15 Local API through a same-origin `/api` proxy, so the
browser never issues cross-origin requests that TheBrain would block with CORS
(the desktop app does not send `Access-Control-Allow-Origin`).

| Variable                | Purpose                                              | Default                  |
| ----------------------- | ---------------------------------------------------- | ------------------------ |
| `THEBRAIN_PROXY_TARGET` | Origin the dev/prod server forwards `/api` to        | `http://localhost:11522` |
| `VITE_API_BASE_URL`     | Seed base URL for fresh installs (ConfigModal field) | `/api/v2`                |

Change the target per run without editing code:

```bash
THEBRAIN_PROXY_TARGET=http://localhost:8001 pnpm dev
```

Restart the server after changing `.env`.

### API version

The seed default is `/api/v2` — TheBrain Local API v2, the current version
(`http://localhost:11522/api/v2`). The OpenAPI schemas for every operation this
app uses are identical between v1 and v2, so either version works today.

### Older TheBrain builds — v1 fallback

If your TheBrain desktop build predates the `:11522` port or only exposes API v1:

1. In ConfigModal, set the API base endpoint to `/api` (v1 paths).
2. If the port isn't `:11522`, point the proxy at it and restart:

   ```bash
   THEBRAIN_PROXY_TARGET=http://localhost:8001 pnpm dev
   ```

The `:8001` port remains fully supported this way; it is simply no longer the
default.

## License

This project is licensed under the GNU GPL-3.0-or-later. See [LICENSE](LICENSE) for details.

## Version History

- `v2.0.0` — React + TypeScript rewrite (current)
- `v1.0.0` — Legacy single-HTML version (archived)
