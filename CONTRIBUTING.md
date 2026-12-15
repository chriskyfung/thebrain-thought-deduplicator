# Contributing to TheBrain Thought Deduplicator

Thank you for considering a contribution to [TheBrain Thought Deduplicator](https://github.com/chriskyfung/thebrain-thought-deduplicator)! This project is a duplicate thought detector and comparison tool for TheBrain 15, built with React 19, TypeScript, Vite, TanStack Query, Zustand, and shadcn/ui.

## Community Guidelines

Please read and follow our [Code of Conduct](.github/CODE_OF_CONDUCT.md). By participating, you agree to uphold these standards. Security vulnerabilities and Code of Conduct violations should be reported through GitHub's [Private Vulnerability Reporting](https://github.com/chriskyfung/thebrain-thought-deduplicator/security/advisories/new).

## Ways to Contribute

- **Report bugs** — Open an issue with steps to reproduce, expected vs. actual behavior, and your environment (Node, pnpm, OS).
- **Request features** — Open an issue describing the use case and desired outcome. Discuss before sending a pull request.
- **Improve docs** — Fix typos, clarify examples, or expand this guide.
- **Write code** — Fix bugs, implement features, or improve tests and tooling.

## Development Setup

### Prerequisites

- Node.js ≥ 24
- pnpm 10

### Get running

```bash
# Clone and install
git clone https://github.com/chriskyfung/thebrain-thought-deduplicator.git
cd thebrain-thought-deduplicator
pnpm install

# Start the dev server (proxies /api to THEBRAIN_PROXY_TARGET, default localhost:11522)
pnpm dev
```

The app includes an **MSW demo mode** with mock data, so you can develop and test without a running TheBrain backend.

### Verification commands

| Command             | Purpose                                |
| ------------------- | -------------------------------------- |
| `pnpm dev`          | Start dev server                       |
| `pnpm typecheck`    | TypeScript check                       |
| `pnpm lint`         | ESLint                                 |
| `pnpm format:check` | Prettier check                         |
| `pnpm test`         | Vitest suite                           |
| `pnpm build`        | Typecheck + production build           |
| `pnpm check`        | typecheck + lint + format:check + test |
| `pnpm knip`         | Dead code detection                    |

Before opening a pull request, ensure `pnpm check` and `pnpm build` both pass.

## Making Changes

### Branch from `main`

Create your feature branch off `main`:

```bash
git checkout main
git pull --ff-only
git checkout -b feat/your-change
```

### Commit style

This project uses [Conventional Commits](https://www.conventionalcommits.org/). Commit message format:

```
<type>(<scope>): <subject>
```

Allowed types: `feat`, `fix`, `chore`, `docs`, `test`, `refactor`.

Examples:

- `feat(scan): add character sweep discovery strategy`
- `fix(ui): prevent duplicate merge dialog on rapid clicks`
- `chore(deps): bump zod to v4`

Do not use `gitmoji` in commit messages. Keep the subject ≤ 50 characters (hard cap 72). Add a body when the _why_ is non-obvious, or for breaking changes, security fixes, data migrations, or reverts.

### Code conventions

- Layer rules are defined in [AGENTS.md](AGENTS.md):
  - `src/domain/` is pure — no React, no fetch, no DOM.
  - API transport lives in `src/data/api/thebrain/client.ts` — no toasts, no zustand, no UI state.
  - Data flows: API → domain → state (zustand) → features (React) → components/ui.
- Every public function needs a unit test colocated as `*.test.ts(x)`.
- Components are PascalCase; hooks are `useXxx` and colocated with the feature that owns them.
- Path alias `@/` → `src/`.
- Format with Prettier (`pnpm format`) before committing.

## Pull Request Process

1. Open a **draft** PR early if you want early feedback.
2. Link the related issue in the description (`Closes #`, `Refs #`).
3. Follow the [pull request template](.github/PULL_REQUEST_TEMPLATE.md) checklist:
   - Follows Conventional Commits
   - `pnpm check` passes
   - `pnpm build` passes
   - Tests colocated for new public functions
   - No `gitmoji` in commit messages
4. Keep PRs small and focused. One concern per PR makes review faster.
5. A maintainer will review, request changes if needed, and merge once CI passes.

Maintainers have merge rights; contributors should not force-push to shared branches.

## Versioning & Releases

Releases follow [semver](https://semver.org/) and are driven by conventional commit types:

- `feat` → minor bump
- `fix` → patch bump
- `BREAKING CHANGE` → major bump

Dependency updates are handled by [Dependabot](.github/dependabot.yml) and land as `chore` commits.

## Questions?

Open an issue for usage questions or design discussions. For security-sensitive matters, use [Private Vulnerability Reporting](https://github.com/chriskyfung/thebrain-thought-deduplicator/security/advisories/new) instead of a public issue.
