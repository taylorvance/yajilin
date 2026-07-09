# Repository Guidelines

## Project Structure & Module Organization

- `src/` holds the React + TypeScript app.
- `src/components/` contains UI components (e.g., grid and control panels).
- `src/logic/` contains puzzle generation, validation, and grid helpers.
- `src/assets/` stores static assets imported by the app.
- `public/` contains static files served as-is.
- Entry points: `src/main.tsx` and `src/App.tsx`.
- Tests live alongside source in `src/**.test.ts` (Vitest).

## Build, Test, and Development Commands

- `pnpm install` installs dependencies and creates `pnpm-lock.yaml`.
- `pnpm dev` starts the Vite dev server with HMR.
- `pnpm build` runs TypeScript build checks and bundles the app.
- `pnpm preview` serves the production build locally.
- `pnpm lint` runs ESLint over the repo.
- `pnpm test` runs the Vitest suite once.
- `pnpm test:watch` runs Vitest in watch mode.

## Coding Style & Naming Conventions

- TypeScript + React with functional components.
- Indentation: 2 spaces; avoid semicolons to match existing style.
- File names: PascalCase for components (`Grid.tsx`), camelCase for logic modules (`generator.ts`).
- Keep pure logic in `src/logic` and UI state in components.
- Run `pnpm lint` before pushing changes.

## Testing Guidelines

- Framework: Vitest.
- Test files: `*.test.ts` or `*.test.tsx` next to the code they cover.
- Focus tests on logic-heavy modules in `src/logic`.
- Run `pnpm test` for CI-style runs; `pnpm test:watch` during development.

## Commit & Pull Request Guidelines

- Commit messages are short, imperative sentences (e.g., "Add tests and pnpm").
- PRs should include: a concise summary, rationale for behavior changes, and screenshots for UI changes.
- Link related issues or tasks when available.

## Configuration & Environment Notes

- pnpm uses a global store (outside the repo) plus a lightweight local `node_modules`.
- Keep the repo clean of build artifacts (`dist/` is ignored by default).
