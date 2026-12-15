# TheBrain Thought Deduplicator

## Stack

- React 19 + TypeScript 5 (strict) + Vite 8 (Rolldown)
- Tailwind CSS v4, lucide-react, shadcn/ui (Radix)
- TanStack Query 5, Zustand 5, Zod 4, Vitest 3, MSW
- pnpm 10, ESLint 9 flat config, Prettier, Husky + lint-staged

## Commands

- `pnpm dev` — dev server: proxies /api to THEBRAIN_PROXY_TARGET (default localhost:11522)
- `pnpm build` — typecheck + production build
- `pnpm test` — vitest run
- `pnpm lint` — eslint
- `pnpm format` — prettier
- `pnpm knip` — dead code detection

## Layer rules (never violate)

1. `src/domain/` is PURE — no React, no fetch, no DOM, no `import.meta.env`.
2. `src/data/api/thebrain/client.ts` is transport ONLY — no toasts, no zustand, no UI state.
3. `src/data/mocks/` (MSW) IS demo mode. There is no `isDemoMode` flag.
4. Data flows: API → domain → state (zustand) → features (React) → components/ui.
5. Every public function needs a unit test colocated as `*.test.ts(x)`.

## Conventions

- Path alias `@/` → `src/`
- Components: PascalCase, exported from `src/components/ui/*` (shadcn) or feature folders
- Hooks: `useXxx`, colocated with the feature that owns them
- Commits: conventional commits (feat/fix/chore/refactor/docs/test), atomic per slice
