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
      (cell) => cell.kind === 'path' || cell.kind === 'wall',
    ).length
    const solutionCount = countPuzzleSolutions(puzzle, {
      maxSolutions: 2,
      maxNodes: 100_000,
      collectSolutions: false,
    })

    expect(
      validatePuzzle(solution.cells, solution.edges, puzzle.rows, puzzle.cols, {
        requireComplete: true,
      }),
    ).toEqual([])
    expect(playerMarkCount).toBe(0)
    expect(puzzle.clues.length).toBeGreaterThan(1)
    expect(solutionCount.count).toBe(1)
    expect(solutionCount.truncated).toBe(false)
    expect(puzzle.generator.difficulty.rating).toBe('uncalibrated')
    expect(puzzle.generator.curation.rating).toBe('heuristic')
    expect(puzzle.generator.curation.candidatesConsidered).toBeGreaterThan(0)
  })

  it('curates across multiple unique candidates instead of accepting the first one', () => {
    const firstUnique = generatePlayPuzzle({
      rows: 5,
      cols: 5,
      seed: 'yajilin',
      maxAttempts: 150,
      curationCandidates: 1,
      clueVariantsPerLayout: 1,
    })
    const curated = generatePlayPuzzle({
      rows: 5,
      cols: 5,
      seed: 'yajilin',
      maxAttempts: 150,
      curationCandidates: 6,
      clueVariantsPerLayout: 1,
    })

    expect(curated.generator.curation.candidatesConsidered).toBe(6)
    expect(curated.generator.curation.score).toBeGreaterThan(
      firstUnique.generator.curation.score,
    )
    expect(curated.id).not.toBe(firstUnique.id)
  })
})
