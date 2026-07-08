import { cellIndex, edgeEndpoints, incidentEdgeIndexes, inBounds } from './grid'
import { type Cell, type Direction, type Point } from './types'

type ValidationOptions = {
  requireComplete?: boolean
}

const countWallsInDirection = (
  cells: Cell[],
  rows: number,
  cols: number,
  start: Point,
  dir: Direction
) => {
  let count = 0
  let row = start.row
  let col = start.col
  while (true) {
    if (dir === 'up') row -= 1
    if (dir === 'right') col += 1
    if (dir === 'down') row += 1
    if (dir === 'left') col -= 1
    if (!inBounds(row, col, rows, cols)) break
    const cell = cells[cellIndex(row, col, cols)]
    if (cell.kind === 'wall') count += 1
  }
  return count
}

export const validatePuzzle = (
  cells: Cell[],
  edges: boolean[],
  rows: number,
  cols: number,
  options: ValidationOptions = {}
) => {
  const issues: string[] = []
  const wallAdjacency: Point[] = []

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const index = cellIndex(row, col, cols)
      const cell = cells[index]
      if (options.requireComplete && cell.kind === 'empty') {
        issues.push(`Undecided cell at r${row + 1}c${col + 1}.`)
      }
      if (cell.kind === 'wall') {
        const neighbors = [
          { row: row - 1, col },
          { row: row + 1, col },
          { row, col: col - 1 },
          { row, col: col + 1 },
        ]
        if (
          neighbors.some((neighbor) => {
            if (!inBounds(neighbor.row, neighbor.col, rows, cols)) return false
            return cells[cellIndex(neighbor.row, neighbor.col, cols)].kind ===
              'wall'
          })
        ) {
          wallAdjacency.push({ row, col })
        }
      }
      if (cell.kind === 'clue') {
        const count = countWallsInDirection(
          cells,
          rows,
          cols,
          { row, col },
          cell.dir
        )
        if (count !== cell.count) {
          issues.push(
            `Clue mismatch at r${row + 1}c${col + 1}: expected ${cell.count}, saw ${count}.`
          )
        }
      }
    }
  }

  if (wallAdjacency.length > 0) {
    issues.push('Adjacent walls detected; Yajilin walls cannot touch orthogonally.')
  }

  const degrees = new Map<number, number>()
  let edgesActive = 0
  edges.forEach((active, index) => {
    if (!active) return
    edgesActive += 1
    const [a, b] = edgeEndpoints(index, rows, cols)
    const aIndex = cellIndex(a.row, a.col, cols)
    const bIndex = cellIndex(b.row, b.col, cols)
    const aCell = cells[aIndex]
    const bCell = cells[bIndex]
    if (aCell.kind !== 'path' || bCell.kind !== 'path') {
      issues.push(
        `Edge at ${index} touches non-path cells (r${a.row + 1}c${a.col + 1}, r${b.row + 1}c${b.col + 1}).`
      )
    }
    degrees.set(aIndex, (degrees.get(aIndex) ?? 0) + 1)
    degrees.set(bIndex, (degrees.get(bIndex) ?? 0) + 1)
  })

  const pathIndexes = cells
    .map((cell, index) => (cell.kind === 'path' ? index : -1))
    .filter((index) => index >= 0)

  pathIndexes.forEach((index) => {
    const degree = degrees.get(index) ?? 0
    if (degree !== 2) {
      issues.push(
        `Path cell r${Math.floor(index / cols) + 1}c${(index % cols) + 1} has degree ${degree}.`
      )
    }
  })

  if (edgesActive > 0) {
    const visited = new Set<number>()
    const stack: number[] = []
    const seed = pathIndexes.find((index) => (degrees.get(index) ?? 0) > 0)
    if (seed !== undefined) {
      stack.push(seed)
      visited.add(seed)
    }
    while (stack.length > 0) {
      const current = stack.pop()
      if (current === undefined) break
      const row = Math.floor(current / cols)
      const col = current % cols
      const incident = incidentEdgeIndexes(row, col, rows, cols)
      incident.forEach((edgeIndex) => {
        if (!edges[edgeIndex]) return
        const [a, b] = edgeEndpoints(edgeIndex, rows, cols)
        const next =
          a.row === row && a.col === col
            ? cellIndex(b.row, b.col, cols)
            : cellIndex(a.row, a.col, cols)
        if (!visited.has(next)) {
          visited.add(next)
          stack.push(next)
        }
      })
    }

    const disconnected = pathIndexes.filter(
      (index) => (degrees.get(index) ?? 0) > 0 && !visited.has(index)
    )
    if (disconnected.length > 0) {
      issues.push('Loop is not a single connected cycle.')
    }
  }

  if (pathIndexes.length === 0 && edgesActive > 0) {
    issues.push('Edges exist but there are no path cells.')
  }

  if (pathIndexes.length > 0 && edgesActive === 0) {
    issues.push('Path cells exist without a loop.')
  }

  if (options.requireComplete && pathIndexes.length === 0) {
    issues.push('Loop is missing.')
  }

  return issues
}
