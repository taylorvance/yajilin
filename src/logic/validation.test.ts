import { describe, expect, it } from 'vitest'
import { createCells, createEdges } from './grid'
import {
  getAdjacentWallIndexes,
  getClueStatus,
  validatePuzzle,
} from './validation'

const expectIssue = (issues: string[], match: RegExp) => {
  expect(issues.some((issue) => match.test(issue))).toBe(true)
}

describe('validatePuzzle', () => {
  it('returns no issues for an empty grid', () => {
    const rows = 2
    const cols = 2
    const cells = createCells(rows, cols)
    const edges = createEdges(rows, cols)
    expect(validatePuzzle(cells, edges, rows, cols)).toEqual([])
  })

  it('requires every non-clue cell to be decided in complete mode', () => {
    const rows = 2
    const cols = 2
    const cells = createCells(rows, cols)
    const edges = createEdges(rows, cols)
    const issues = validatePuzzle(cells, edges, rows, cols, {
      requireComplete: true,
    })
    expectIssue(issues, /Undecided cell at r1c1/)
    expectIssue(issues, /Loop is missing/)
  })

  it('flags adjacent walls', () => {
    const rows = 2
    const cols = 2
    const cells = createCells(rows, cols)
    const edges = createEdges(rows, cols)
    cells[0] = { kind: 'wall' }
    cells[1] = { kind: 'wall' }
    const issues = validatePuzzle(cells, edges, rows, cols)
    expectIssue(issues, /Adjacent walls detected/)
  })

  it('flags mismatched clue counts', () => {
    const rows = 1
    const cols = 3
    const cells = createCells(rows, cols)
    const edges = createEdges(rows, cols)
    cells[0] = { kind: 'clue', dir: 'right', count: 1 }
    const issues = validatePuzzle(cells, edges, rows, cols)
    expectIssue(issues, /Clue mismatch at r1c1/)
  })

  it('flags edges touching non-path cells', () => {
    const rows = 1
    const cols = 2
    const cells = createCells(rows, cols)
    const edges = createEdges(rows, cols)
    edges[0] = true
    const issues = validatePuzzle(cells, edges, rows, cols)
    expectIssue(issues, /touches non-path cells/)
  })

  it('flags disconnected loop segments', () => {
    const rows = 2
    const cols = 2
    const cells = createCells(rows, cols)
    const edges = createEdges(rows, cols)
    cells[0] = { kind: 'path' }
    cells[1] = { kind: 'path' }
    cells[2] = { kind: 'path' }
    cells[3] = { kind: 'path' }
    edges[0] = true
    edges[1] = true
    const issues = validatePuzzle(cells, edges, rows, cols)
    expectIssue(issues, /Loop is not a single connected cycle/)
  })
})

describe('getClueStatus', () => {
  it('keeps a zero clue pending until every cell in its ray is resolved', () => {
    const cells = createCells(1, 3)
    cells[0] = { kind: 'clue', dir: 'right', count: 0 }

    expect(getClueStatus(cells, 1, 3, { row: 0, col: 0 })).toBeNull()

    cells[1] = { kind: 'path' }
    cells[2] = { kind: 'path' }

    expect(getClueStatus(cells, 1, 3, { row: 0, col: 0 })).toBe(
      'completed'
    )
  })

  it('requires non-wall cells to be resolved for numbered clues', () => {
    const cells = createCells(1, 4)
    cells[0] = { kind: 'clue', dir: 'right', count: 1 }
    cells[1] = { kind: 'wall' }
    cells[2] = { kind: 'path' }

    expect(getClueStatus(cells, 1, 4, { row: 0, col: 0 })).toBeNull()

    cells[3] = { kind: 'path' }

    expect(getClueStatus(cells, 1, 4, { row: 0, col: 0 })).toBe(
      'completed'
    )
  })

  it('flags overfilled clues as incorrect even when their ray is unresolved', () => {
    const cells = createCells(1, 4)
    cells[0] = { kind: 'clue', dir: 'right', count: 1 }
    cells[1] = { kind: 'wall' }
    cells[2] = { kind: 'wall' }

    expect(getClueStatus(cells, 1, 4, { row: 0, col: 0 })).toBe(
      'incorrect'
    )
  })

  it('flags underfilled clues as incorrect once their ray is resolved', () => {
    const cells = createCells(1, 4)
    cells[0] = { kind: 'clue', dir: 'right', count: 2 }
    cells[1] = { kind: 'wall' }
    cells[2] = { kind: 'path' }
    cells[3] = { kind: 'path' }

    expect(getClueStatus(cells, 1, 4, { row: 0, col: 0 })).toBe(
      'incorrect'
    )
  })

  it('treats fixed clues in the ray as resolved', () => {
    const cells = createCells(1, 3)
    cells[0] = { kind: 'clue', dir: 'right', count: 0 }
    cells[1] = { kind: 'clue', dir: 'left', count: 0 }
    cells[2] = { kind: 'path' }

    expect(getClueStatus(cells, 1, 3, { row: 0, col: 0 })).toBe(
      'completed'
    )
  })
})

describe('getAdjacentWallIndexes', () => {
  it('returns both cells in each orthogonally adjacent wall pair', () => {
    const cells = createCells(2, 3)
    cells[0] = { kind: 'wall' }
    cells[1] = { kind: 'wall' }
    cells[4] = { kind: 'wall' }

    expect([...getAdjacentWallIndexes(cells, 2, 3)].sort()).toEqual([0, 1, 4])
  })

  it('does not flag diagonally adjacent walls', () => {
    const cells = createCells(2, 2)
    cells[0] = { kind: 'wall' }
    cells[3] = { kind: 'wall' }

    expect(getAdjacentWallIndexes(cells, 2, 2).size).toBe(0)
  })
})
