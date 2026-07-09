import { type Cell, type Point } from './types'

export const createCells = (rows: number, cols: number): Cell[] =>
  Array.from({ length: rows * cols }, (): Cell => ({ kind: 'empty' }))

export const createEdges = (rows: number, cols: number) =>
  Array.from({ length: rows * (cols - 1) + (rows - 1) * cols }, () => false)

export const cellIndex = (row: number, col: number, cols: number) =>
  row * cols + col

export const inBounds = (
  row: number,
  col: number,
  rows: number,
  cols: number,
) => row >= 0 && row < rows && col >= 0 && col < cols

export const buildGridTemplate = (count: number) =>
  Array.from({ length: count * 2 - 1 }, (_, index) =>
    index % 2 === 0 ? 'var(--cell-size)' : 'var(--edge-size)',
  ).join(' ')

export const edgeIndexBetween = (
  a: Point,
  b: Point,
  rows: number,
  cols: number,
) => {
  if (a.row === b.row && Math.abs(a.col - b.col) === 1) {
    const minCol = Math.min(a.col, b.col)
    return a.row * (cols - 1) + minCol
  }
  if (a.col === b.col && Math.abs(a.row - b.row) === 1) {
    const minRow = Math.min(a.row, b.row)
    return rows * (cols - 1) + minRow * cols + a.col
  }
  throw new Error('Points are not adjacent.')
}

export const edgeEndpoints = (
  index: number,
  rows: number,
  cols: number,
): [Point, Point] => {
  const horizontalCount = rows * (cols - 1)
  if (index < horizontalCount) {
    const row = Math.floor(index / (cols - 1))
    const col = index % (cols - 1)
    return [
      { row, col },
      { row, col: col + 1 },
    ]
  }
  const offset = index - horizontalCount
  const row = Math.floor(offset / cols)
  const col = offset % cols
  return [
    { row, col },
    { row: row + 1, col },
  ]
}

export const incidentEdgeIndexes = (
  row: number,
  col: number,
  rows: number,
  cols: number,
) => {
  const indexes: number[] = []
  const horizontalCount = rows * (cols - 1)
  if (col > 0) indexes.push(row * (cols - 1) + (col - 1))
  if (col < cols - 1) indexes.push(row * (cols - 1) + col)
  if (row > 0) indexes.push(horizontalCount + (row - 1) * cols + col)
  if (row < rows - 1) indexes.push(horizontalCount + row * cols + col)
  return indexes
}
