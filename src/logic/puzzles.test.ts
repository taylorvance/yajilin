import { describe, expect, it } from 'vitest'
import {
  createPuzzleCells,
  createSolutionState,
  starterPuzzles,
} from './puzzles'
import { validatePuzzle } from './validation'

describe('starter puzzles', () => {
  it('have valid solved states', () => {
    starterPuzzles.forEach((puzzle) => {
      const solution = createSolutionState(puzzle)

      expect(
        validatePuzzle(
          solution.cells,
          solution.edges,
          puzzle.rows,
          puzzle.cols,
          {
            requireComplete: true,
          },
        ),
      ).toEqual([])
    })
  })

  it('start with only clue cells filled', () => {
    starterPuzzles.forEach((puzzle) => {
      const cells = createPuzzleCells(puzzle)
      const clueCount = cells.filter((cell) => cell.kind === 'clue').length
      const playerMarkCount = cells.filter(
        (cell) => cell.kind === 'path' || cell.kind === 'wall',
      ).length

      expect(clueCount).toBe(puzzle.clues.length)
      expect(playerMarkCount).toBe(0)
    })
  })
})
