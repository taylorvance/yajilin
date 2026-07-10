# Yajilin

A React + TypeScript Yajilin puzzle app focused on fast play and generated
puzzles.

The app provides a playable board, fixed clue cells, path and wall marking,
drag-created loop segments, undo/redo, theme support, and optional rule
feedback. Generated puzzles are validated for a unique solution and use an
interactive generation profile so creating a new puzzle does not block the UI
for long. The selected puzzle is stored in a compact URL-safe representation,
so copying the current browser URL shares the same clue grid.

## Commands

- `pnpm install` installs dependencies.
- `pnpm dev` starts the Vite dev server.
- `pnpm format` formats tracked project files with Prettier.
- `pnpm format:check` checks formatting without changing files.
- `pnpm lint` runs ESLint.
- `pnpm puzzles:generate` generates a standalone curated puzzle-pool JSON file.
- `pnpm test` runs the Vitest suite once.
- `pnpm build` runs TypeScript checks and builds the production bundle.
- `pnpm verify` checks formatting, lint, tests, and the production build.
- `pnpm preview` serves the production build locally.

## Project Structure

- `src/App.tsx` owns the main play state and controls.
- `src/components/Grid.tsx` renders the board.
- `src/logic/` contains grid helpers, puzzle fixtures, validation, solver, and
  generator logic.
- `SPEC.md` is the source of truth for intended product behavior.
- `.declog.md` records significant implementation decisions.

## Puzzle Generation

Generation starts from a solved loop, places non-adjacent walls off the loop,
derives clue cells, and uses an exact solver to require uniqueness. In the app,
new puzzles are generated in a Web Worker so solver and curation work does not
block board interaction.

The `pnpm puzzles:generate` script is a separate batch curation tool for
exporting encoded givens and metrics to JSON. The current difficulty label is
explicitly uncalibrated and should not be treated as a human difficulty rating.
