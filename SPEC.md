# Yajilin Spec

This file is the source of truth for intended product behavior. When the app,
tests, README, or implementation disagree with this file, update the spec first
or make the implementation conform.

## Product Goal

Build a fast, minimal Yajilin app centered on solving generated puzzles.

The primary experience is play mode. The app should feel like marking a puzzle
grid, not operating an editor.

## Rules

The app uses canonical Yajilin rules:

- The puzzle is a rectangular grid.
- Some cells are clue cells containing a direction and a number.
- The player marks non-clue cells as either wall or path.
- Walls cannot touch orthogonally.
- Each clue number equals the count of wall cells in its indicated direction.
- Every non-clue, non-wall cell must be part of one single non-branching loop.
- The loop cannot pass through clue cells or wall cells.
- Each path cell in the completed loop has degree 2.

## Play Mode

Play mode is the main surface.

- The first screen is the playable board, not a landing page or editor.
- Clue cells are fixed givens and cannot be changed by the player.
- Non-clue cells cycle on click: empty -> path -> wall -> empty.
- Clicking a path cell is only a mark. It does not infer or create path
  direction.
- Loop segments are created only by dragging from one cell into an adjacent
  non-clue, non-wall cell.
- Dragging across an existing loop segment erases loop segments for that drag.
- There are no visible controls between cells.
- Loop segments are rendered inside path cells, from the cell center toward
  connected adjacent cells.
- Dragging into a clue or wall cell is ignored.
- Dragging cannot create a path cell with degree greater than 2.
- Clearing or cycling away from a path cell removes incident loop segments.
- Drag-erasing may clear isolated path marks left without loop segments.
- Solved status is automatic. There is no manual Check button.
- Reset restores the current puzzle to its givens.
- Undo and redo are core digital controls. They are not hints.

## UI

The interface should stay quiet and stable.

- `Yajilin` is the primary title.
- Controls should be minimal: puzzle selection, undo, redo, reset, and
  settings.
- Solved feedback should appear on the board only when solved, such as a border
  or small check mark. There is no always-visible in-progress indicator.
- Layout should not shift based on status text, puzzle title length, or other
  small content changes.
- The layout is responsive and must not disable browser zoom.
- One-finger movement that starts on the board is reserved for drawing. Page
  scrolling remains available outside the board, and pinch zoom remains
  available on the board.
- Avoid side panels unless they directly support solving.
- Avoid editor affordances in play mode.
- Avoid in-app instructional prose unless it is necessary for a control label or
  accessible name.

## Assist Settings

Assist features are explicit opt-ins, not a single vague mode.

- Assist settings persist locally.
- Rule feedback may mark completed clues, flag incorrect clues, and flag
  orthogonally adjacent walls.
- Clue feedback should not be required to solve a puzzle.
- Automatic path completion is undecided and should not be enabled by default.

## History

Undo and redo are part of the core solving workflow.

- Cell cycling, path drawing, and path erasing should be undoable.
- Repeated cycling on the same cell before another board action should count as
  one undoable action.
- A continuous drag gesture should count as one undoable action.
- Changing puzzles and resetting a puzzle clear history.
- Keyboard shortcuts should support standard platform undo/redo gestures.

Bookmarks and skip-backs are planned but not MVP. A bookmark should preserve a
full board state so the player can explore and return without receiving a
deductive hint.

## Puzzle Data

The internal puzzle model separates givens, player state, and solution data.

- Givens are clue cells: row, column, direction, count.
- Player state is separate: cell marks and loop segments.
- Generated puzzles may carry a hidden solution for tests, validation, and
  debugging.
- Worker and batch generation results shared with the app contain encoded givens
  and metadata only, not hidden solutions.
- A player solve is accepted by rule validation, not by comparing to a single
  stored solution.
- Puzzle givens have a compact, versioned URL representation containing the
  dimensions and clues. Shared puzzle URLs do not depend on regenerating from a
  seed and do not expose a hidden solution.
- Player marks and history are not part of the puzzle URL.

Current hand-authored fixtures are provisional UI smoke tests. They are not a
quality bar for real generated puzzles.

## Generator

The generator must produce playable puzzles, not just valid solved boards.

Required guarantees:

- The puzzle obeys Yajilin rules.
- The puzzle has exactly one solution.
- The generated clues are consistent with the hidden solution.
- The output uses the canonical puzzle data model.

Preferred approach:

1. Generate a complete solved board.
2. Derive candidate clue cells from that solved board.
3. Remove or vary clues while a complete solver confirms uniqueness.
4. Score difficulty with a logic solver where possible.
5. Keep only puzzles that pass validation and uniqueness checks.

Interactive generation should run off the main UI thread. Generation may also
run offline to allow larger candidate volumes, stricter solver limits, and
human-reviewable curation before puzzles enter a future runtime pool.

Do not add bespoke aesthetic filters without evidence from playtesting. Generator
quality should start from structural guarantees, difficulty calibration, and
actual solver feedback.

## Difficulty

Difficulty is an estimate, not an authority.

- A complete search solver is required for uniqueness.
- Search cost alone is not a reliable human difficulty metric.
- Human-facing difficulty should come from a logic solver that applies
  human-legible deductions in stages.
- Basic deterministic deductions imply easier puzzles.
- Limited contradiction or lookahead implies harder puzzles.
- Broad guessing should either be labeled hard or rejected.
- Difficulty labels should be calibrated against playtesting.

## Non-Goals

- No editor UI in the current product.
- No manual clue authoring controls in play mode.
- No intercell edge buttons.
- No quality rules based on speculative visual pattern policing.
- No generator output accepted without uniqueness checking.
- No automatic path completion in default play mode.

## Open Questions

- Which human-legible Yajilin deductions should the first logic solver support?
- What board sizes should be generated first?
- Should generated puzzles expose difficulty labels initially, or keep labels
  hidden until calibrated?
- Should shared URLs optionally include player progress or remain
  puzzle-definition-only?
- Should assist mode include local forced-path completion for tunnels, corners,
  or other unambiguous path cells?
- What bookmark and skip-back UI should the app support?
