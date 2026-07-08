import {
  cellIndex,
  createCells,
  createEdges,
  edgeIndexBetween,
  inBounds,
} from './grid'
import {
  createSolutionState,
  type PlayPuzzle,
  type PuzzleClue,
} from './puzzles'
import { countPuzzleSolutions } from './solver'
import { directions, type Cell, type Direction, type Point } from './types'
import { validatePuzzle } from './validation'

type Random = () => number

export type GeneratePlayPuzzleOptions = {
  rows?: number
  cols?: number
  seed?: number | string
  maxAttempts?: number
  minLoopCoverage?: number
  maxLoopCoverage?: number
  maxSolverNodes?: number
}

export type GeneratedDifficultyEstimate = {
  label: PlayPuzzle['difficulty']
  rating: 'uncalibrated'
  searchDecisionDepth: number
  searchNodes: number
}

export type GeneratedPlayPuzzle = PlayPuzzle & {
  generator: {
    seed: number | string
    attempts: number
    uniquenessSearchNodes: number
    difficulty: GeneratedDifficultyEstimate
  }
}

const DEFAULT_ROWS = 5
const DEFAULT_COLS = 5

const hashSeed = (seed: number | string) => {
  if (typeof seed === 'number') return seed >>> 0

  let hash = 2_166_136_261
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index)
    hash = Math.imul(hash, 16_777_619)
  }
  return hash >>> 0
}

const createSeededRandom = (seed: number | string): Random => {
  let state = hashSeed(seed)

  return () => {
    state += 0x6d2b79f5
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}

const randomInt = (random: Random, min: number, max: number) =>
  min + Math.floor(random() * (max - min + 1))

const shuffle = <T,>(items: T[], random: Random) => {
  const next = items.slice()
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1))
    ;[next[index], next[swapIndex]] = [next[swapIndex], next[index]]
  }
  return next
}

const pointFromIndex = (index: number, cols: number): Point => ({
  row: Math.floor(index / cols),
  col: index % cols,
})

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
  maxCoverage: number,
  random: Random
) => {
  const total = rows * cols
  const minLen = Math.max(4, Math.floor(total * minCoverage))
  const maxLen = Math.max(minLen, Math.floor(total * maxCoverage))
  const attempts = 260

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const start: Point = {
      row: Math.floor(random() * rows),
      col: Math.floor(random() * cols),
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
      if (canClose && (length >= maxLen || random() < 0.35)) {
        return true
      }
      if (length >= maxLen) return false

      const choices = shuffle(
        neighbors.filter((neighbor) => {
          const index = cellIndex(neighbor.row, neighbor.col, cols)
          return !visited.has(index)
        }),
        random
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
  wallIndexes: Set<number>,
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
    if (wallIndexes.has(cellIndex(row, col, cols))) count += 1
  }

  return count
}

const countCellsInDirection = (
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
    count += 1
  }

  return count
}

const hasAdjacentWall = (
  index: number,
  wallIndexes: Set<number>,
  rows: number,
  cols: number
) => {
  const point = pointFromIndex(index, cols)
  return [
    { row: point.row - 1, col: point.col },
    { row: point.row + 1, col: point.col },
    { row: point.row, col: point.col - 1 },
    { row: point.row, col: point.col + 1 },
  ].some(
    (neighbor) =>
      inBounds(neighbor.row, neighbor.col, rows, cols) &&
      wallIndexes.has(cellIndex(neighbor.row, neighbor.col, cols))
  )
}

const chooseWallIndexes = (
  offLoopIndexes: number[],
  rows: number,
  cols: number,
  random: Random
) => {
  const minWalls = Math.max(1, Math.floor(offLoopIndexes.length * 0.25))
  const maxWalls = Math.max(minWalls, Math.floor(offLoopIndexes.length * 0.55))
  const targetWalls = randomInt(random, minWalls, maxWalls)
  const wallIndexes = new Set<number>()

  for (const index of shuffle(offLoopIndexes, random)) {
    if (wallIndexes.size >= targetWalls) break
    if (hasAdjacentWall(index, wallIndexes, rows, cols)) continue
    wallIndexes.add(index)
  }

  return wallIndexes.size >= minWalls ? wallIndexes : null
}

const chooseDirection = (
  point: Point,
  wallIndexes: Set<number>,
  rows: number,
  cols: number,
  random: Random
) => {
  const weightedDirections = directions.flatMap((dir) => {
    const rayLength = countCellsInDirection(rows, cols, point, dir)
    if (rayLength === 0) return []

    const wallCount = countWallsInDirection(
      wallIndexes,
      rows,
      cols,
      point,
      dir
    )
    const weight = wallCount > 0 ? 5 + wallCount * 2 : 1
    return Array.from({ length: weight }, () => dir)
  })

  return weightedDirections[
    Math.floor(random() * weightedDirections.length)
  ]
}

const buildClues = (
  offLoopIndexes: number[],
  wallIndexes: Set<number>,
  rows: number,
  cols: number,
  random: Random
): PuzzleClue[] =>
  offLoopIndexes
    .filter((index) => !wallIndexes.has(index))
    .map((index) => {
      const point = pointFromIndex(index, cols)
      const dir = chooseDirection(point, wallIndexes, rows, cols, random)
      return {
        ...point,
        dir,
        count: countWallsInDirection(wallIndexes, rows, cols, point, dir),
      }
    })

const estimateDifficulty = (
  searchDecisionDepth: number,
  searchNodes: number
): GeneratedDifficultyEstimate => {
  const label =
    searchDecisionDepth <= 1
      ? 'starter'
      : searchDecisionDepth <= 5
        ? 'easy'
        : searchDecisionDepth <= 12
          ? 'medium'
          : 'hard'

  return {
    label,
    rating: 'uncalibrated',
    searchDecisionDepth,
    searchNodes,
  }
}

const solvedCellsFromPuzzle = (puzzle: PlayPuzzle): Cell[] => {
  const cells = createCells(puzzle.rows, puzzle.cols)

  puzzle.clues.forEach((clue) => {
    cells[cellIndex(clue.row, clue.col, puzzle.cols)] = {
      kind: 'clue',
      dir: clue.dir,
      count: clue.count,
    }
  })

  puzzle.solution.walls.forEach((wall) => {
    cells[cellIndex(wall.row, wall.col, puzzle.cols)] = { kind: 'wall' }
  })

  puzzle.solution.loop.forEach((point) => {
    cells[cellIndex(point.row, point.col, puzzle.cols)] = { kind: 'path' }
  })

  return cells
}

export const generatePlayPuzzle = (
  options: GeneratePlayPuzzleOptions = {}
): GeneratedPlayPuzzle => {
  const rows = options.rows ?? DEFAULT_ROWS
  const cols = options.cols ?? DEFAULT_COLS
  if (rows < 4 || cols < 4) {
    throw new Error('Generated Yajilin puzzles must be at least 4x4.')
  }

  const seed = options.seed ?? Date.now()
  const random = createSeededRandom(seed)
  const maxAttempts = options.maxAttempts ?? 250
  const minLoopCoverage = options.minLoopCoverage ?? 0.52
  const maxLoopCoverage = options.maxLoopCoverage ?? 0.72
  const maxSolverNodes = options.maxSolverNodes ?? 100_000

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const loop = generateLoop(
      rows,
      cols,
      minLoopCoverage,
      maxLoopCoverage,
      random
    )
    const loopIndexes = new Set(
      loop.map((point) => cellIndex(point.row, point.col, cols))
    )
    const offLoopIndexes = Array.from({ length: rows * cols }, (_, index) =>
      index
    ).filter((index) => !loopIndexes.has(index))

    if (offLoopIndexes.length < 3) continue

    const wallIndexes = chooseWallIndexes(offLoopIndexes, rows, cols, random)
    if (!wallIndexes) continue

    const clues = buildClues(offLoopIndexes, wallIndexes, rows, cols, random)
    if (clues.length < 2) continue

    const puzzle: PlayPuzzle = {
      id: `generated-${String(seed)}-${attempt}`,
      title: `Generated ${rows}x${cols}`,
      difficulty: 'easy',
      rows,
      cols,
      clues,
      solution: {
        walls: Array.from(wallIndexes, (index) => pointFromIndex(index, cols)),
        loop,
      },
    }
    const solution = createSolutionState(puzzle)
    const issues = validatePuzzle(
      solution.cells,
      solution.edges,
      rows,
      cols,
      { requireComplete: true }
    )

    if (issues.length > 0) continue

    const uniqueness = countPuzzleSolutions(puzzle, {
      maxSolutions: 2,
      maxNodes: maxSolverNodes,
      collectSolutions: false,
    })

    if (uniqueness.count !== 1 || uniqueness.truncated) continue

    const difficulty = estimateDifficulty(
      uniqueness.maxDecisionDepth,
      uniqueness.nodes
    )

    return {
      ...puzzle,
      difficulty: difficulty.label,
      generator: {
        seed,
        attempts: attempt,
        uniquenessSearchNodes: uniqueness.nodes,
        difficulty,
      },
    }
  }

  throw new Error(
    `Unable to generate a unique ${rows}x${cols} puzzle after ${maxAttempts} attempts.`
  )
}

export const generatePuzzle = (
  rows: number,
  cols: number,
  loopCoverage: number,
  wallDensity: number,
  clueDensity: number
) => {
  void wallDensity
  void clueDensity

  const puzzle = generatePlayPuzzle({
    rows,
    cols,
    minLoopCoverage: Math.max(0.2, loopCoverage - 0.1),
    maxLoopCoverage: Math.min(0.9, loopCoverage + 0.1),
  })
  const edges = createEdges(rows, cols)

  puzzle.solution.loop.forEach((point, index) => {
    const next = puzzle.solution.loop[(index + 1) % puzzle.solution.loop.length]
    edges[edgeIndexBetween(point, next, rows, cols)] = true
  })

  return {
    cells: solvedCellsFromPuzzle(puzzle),
    edges,
  }
}
