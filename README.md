# Yajilin

A React + TypeScript Yajilin puzzle app focused on fast play and generated
puzzles.

The app provides a playable board, fixed clue cells, path and wall marking,
drag-created loop segments, undo/redo, theme support, and optional rule
feedback. Generated puzzles are validated for a unique solution and use an
interactive generation profile so creating a new puzzle does not block the UI
for long.

## Commands

- `pnpm install` installs dependencies.
- `pnpm dev` starts the Vite dev server.
- `pnpm lint` runs ESLint.
- `pnpm test` runs the Vitest suite once.
- `pnpm build` runs TypeScript checks and builds the production bundle.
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
derives clue cells, and uses an exact solver to require uniqueness. The current
difficulty label is explicitly uncalibrated and should not be treated as a
human difficulty rating.
