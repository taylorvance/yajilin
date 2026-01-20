import {
  cellIndex,
  createCells,
  createEdges,
  edgeIndexBetween,
  inBounds,
} from './grid'
import { directions, type Cell, type Direction, type Point } from './types'

const shuffle = <T,>(items: T[]) => {
  const next = items.slice()
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[next[index], next[swapIndex]] = [next[swapIndex], next[index]]
  }
  return next
}

const getNeighbors = (point: Point, rows: number, cols: number): Point[] =>
  directions
    .map((dir) => {
      if (dir === 'up') return { row: point.row - 1, col: point.col }
      if (dir === 'right') return { row: point.row, col: point.col + 1 }
      if (dir === 'down') return { row: point.row + 1, col: point.col }
      return { row: point.row, col: point.col - 1 }
    })
    .filter((next) => inBounds(next.row, next.col, rows, cols))

const generatePerimeterLoop = (rows: number, cols: number): Point[] => {
  const path: Point[] = []
  for (let col = 0; col < cols; col += 1) {
    path.push({ row: 0, col })
  }
  for (let row = 1; row < rows; row += 1) {
    path.push({ row, col: cols - 1 })
  }
  for (let col = cols - 2; col >= 0; col -= 1) {
    path.push({ row: rows - 1, col })
  }
  for (let row = rows - 2; row > 0; row -= 1) {
    path.push({ row, col: 0 })
  }
  return path
}

const generateLoop = (
  rows: number,
  cols: number,
  minCoverage: number,
  maxCoverage: number
) => {
  const total = rows * cols
  const minLen = Math.max(4, Math.floor(total * minCoverage))
  const maxLen = Math.max(minLen, Math.floor(total * maxCoverage))
  const attempts = 220

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const start: Point = {
      row: Math.floor(Math.random() * rows),
      col: Math.floor(Math.random() * cols),
    }
    const path: Point[] = [start]
    const visited = new Set([cellIndex(start.row, start.col, cols)])

    const dfs = (current: Point): boolean => {
      const length = path.length
      const neighbors = getNeighbors(current, rows, cols)
      const canClose =
        length >= minLen &&
        neighbors.some(
          (candidate) =>
            candidate.row === start.row && candidate.col === start.col
        )
      if (canClose && (length >= maxLen || Math.random() < 0.35)) {
        return true
      }
      if (length >= maxLen) return false

      const choices = shuffle(
        neighbors.filter((neighbor) => {
          const index = cellIndex(neighbor.row, neighbor.col, cols)
          return !visited.has(index)
        })
      )

      for (const next of choices) {
        const index = cellIndex(next.row, next.col, cols)
        visited.add(index)
        path.push(next)
        if (dfs(next)) return true
        path.pop()
        visited.delete(index)
      }
      return false
    }

    if (dfs(start)) {
      return path
    }
  }

  return generatePerimeterLoop(rows, cols)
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

export const generatePuzzle = (
  rows: number,
  cols: number,
  loopCoverage: number,
  wallDensity: number,
  clueDensity: number
) => {
  const minCoverage = Math.max(0.2, loopCoverage - 0.1)
  const maxCoverage = Math.min(0.9, loopCoverage + 0.1)
  const loop = generateLoop(rows, cols, minCoverage, maxCoverage)
  const nextCells = createCells(rows, cols)
  const nextEdges = createEdges(rows, cols)

  loop.forEach((point, index) => {
    const cellIdx = cellIndex(point.row, point.col, cols)
    nextCells[cellIdx] = { kind: 'path' }
    const nextPoint = loop[(index + 1) % loop.length]
    const edgeIdx = edgeIndexBetween(point, nextPoint, rows, cols)
    nextEdges[edgeIdx] = true
  })

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const index = cellIndex(row, col, cols)
      if (nextCells[index].kind !== 'empty') continue
      if (Math.random() < wallDensity) {
        const neighbors = [
          { row: row - 1, col },
          { row: row + 1, col },
          { row, col: col - 1 },
          { row, col: col + 1 },
        ]
        const hasAdjacentWall = neighbors.some((neighbor) => {
          if (!inBounds(neighbor.row, neighbor.col, rows, cols)) return false
          return (
            nextCells[cellIndex(neighbor.row, neighbor.col, cols)].kind ===
            'wall'
          )
        })
        if (!hasAdjacentWall) {
          nextCells[index] = { kind: 'wall' }
        }
      }
    }
  }

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const index = cellIndex(row, col, cols)
      if (nextCells[index].kind !== 'empty') continue
      if (Math.random() < clueDensity) {
        const dir = directions[Math.floor(Math.random() * directions.length)]
        const count = countWallsInDirection(
          nextCells,
          rows,
          cols,
          { row, col },
          dir
        )
        nextCells[index] = { kind: 'clue', dir, count }
      }
    }
  }

  return { cells: nextCells, edges: nextEdges }
}
