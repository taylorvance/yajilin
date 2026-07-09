import { describe, expect, it } from 'vitest'
import {
  buildGridTemplate,
  edgeEndpoints,
  edgeIndexBetween,
  incidentEdgeIndexes,
} from './grid'

const pointsMatch = (
  a: { row: number; col: number },
  b: { row: number; col: number },
) => a.row === b.row && a.col === b.col

describe('grid helpers', () => {
  it('buildGridTemplate alternates cell and edge sizes', () => {
    expect(buildGridTemplate(3)).toBe(
      'var(--cell-size) var(--edge-size) var(--cell-size) var(--edge-size) var(--cell-size)',
    )
  })

  it('edgeIndexBetween and edgeEndpoints agree for horizontal edges', () => {
    const rows = 3
    const cols = 3
    const start = { row: 1, col: 1 }
    const end = { row: 1, col: 2 }
    const index = edgeIndexBetween(start, end, rows, cols)
    const [a, b] = edgeEndpoints(index, rows, cols)
    expect(
      (pointsMatch(a, start) && pointsMatch(b, end)) ||
        (pointsMatch(a, end) && pointsMatch(b, start)),
    ).toBe(true)
  })

  it('edgeIndexBetween and edgeEndpoints agree for vertical edges', () => {
    const rows = 3
    const cols = 3
    const start = { row: 0, col: 2 }
    const end = { row: 1, col: 2 }
    const index = edgeIndexBetween(start, end, rows, cols)
    const [a, b] = edgeEndpoints(index, rows, cols)
    expect(
      (pointsMatch(a, start) && pointsMatch(b, end)) ||
        (pointsMatch(a, end) && pointsMatch(b, start)),
    ).toBe(true)
  })

  it('incidentEdgeIndexes returns expected edges for corners and center', () => {
    const rows = 3
    const cols = 3
    expect(incidentEdgeIndexes(0, 0, rows, cols)).toEqual([0, 6])
    expect(incidentEdgeIndexes(1, 1, rows, cols)).toEqual([2, 3, 7, 10])
  })
})
