import { describe, expect, it } from 'vitest'
import { countPuzzleSolutions } from './solver'

describe('countPuzzleSolutions', () => {
  it('counts the one loop on an unclued 2x2 board', () => {
    const result = countPuzzleSolutions({
      rows: 2,
      cols: 2,
      clues: [],
    })

    expect(result.count).toBe(1)
    expect(result.truncated).toBe(false)
  })

  it('counts alternate loops as distinct solutions', () => {
    const result = countPuzzleSolutions(
      {
        rows: 3,
        cols: 4,
        clues: [],
      },
      { maxSolutions: 2 },
    )

    expect(result.count).toBe(2)
  })
})
