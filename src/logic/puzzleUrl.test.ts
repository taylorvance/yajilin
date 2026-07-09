import { describe, expect, it } from 'vitest'
import { generatePlayPuzzle } from './generator'
import { decodePlayPuzzle, encodePlayPuzzle } from './puzzleUrl'
import { starterPuzzles } from './puzzles'

describe('puzzle URL encoding', () => {
  it('round-trips puzzle givens without embedding the solution', () => {
    starterPuzzles.forEach((puzzle) => {
      const encoded = encodePlayPuzzle(puzzle)
      const decoded = decodePlayPuzzle(encoded)

      expect(decoded.rows).toBe(puzzle.rows)
      expect(decoded.cols).toBe(puzzle.cols)
      expect(decoded.clues).toEqual(
        puzzle.clues
          .slice()
          .sort(
            (left, right) =>
              left.row * puzzle.cols +
              left.col -
              (right.row * puzzle.cols + right.col),
          ),
      )
      expect(decoded.solution).toBeUndefined()
      expect(encodePlayPuzzle(decoded)).toBe(encoded)
    })
  })

  it('keeps a generated 7x7 puzzle compact', () => {
    const puzzle = generatePlayPuzzle({
      rows: 7,
      cols: 7,
      seed: 'url-size',
      maxAttempts: 150,
    })

    expect(encodePlayPuzzle(puzzle).length).toBeLessThan(80)
  })

  it('rejects malformed and structurally invalid payloads', () => {
    expect(() => decodePlayPuzzle('not+base64')).toThrow()
    expect(() => decodePlayPuzzle('AQMDAQEE')).toThrow()
  })
})
