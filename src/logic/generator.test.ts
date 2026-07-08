import { describe, expect, it } from 'vitest'
import { generatePlayPuzzle } from './generator'
import { createPuzzleCells, createSolutionState } from './puzzles'
import { countPuzzleSolutions } from './solver'
import { validatePuzzle } from './validation'

describe('generatePlayPuzzle', () => {
  it('returns a valid unique puzzle in the play data model', () => {
    const puzzle = generatePlayPuzzle({
      rows: 5,
      cols: 5,
      seed: 'generator-contract',
      maxAttempts: 150,
    })
    const solution = createSolutionState(puzzle)
    const givenCells = createPuzzleCells(puzzle)
    const playerMarkCount = givenCells.filter(
      (cell) => cell.kind === 'path' || cell.kind === 'wall'
    ).length
    const solutionCount = countPuzzleSolutions(puzzle, {
      maxSolutions: 2,
      maxNodes: 100_000,
      collectSolutions: false,
    })

    expect(
      validatePuzzle(solution.cells, solution.edges, puzzle.rows, puzzle.cols, {
        requireComplete: true,
      })
    ).toEqual([])
    expect(playerMarkCount).toBe(0)
    expect(puzzle.clues.length).toBeGreaterThan(1)
    expect(solutionCount.count).toBe(1)
    expect(solutionCount.truncated).toBe(false)
    expect(puzzle.generator.difficulty.rating).toBe('uncalibrated')
  })
})
