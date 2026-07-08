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
  curationCandidates?: number
  clueVariantsPerLayout?: number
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

export type GeneratedCurationEstimate = {
  rating: 'heuristic'
  score: number
  candidatesConsidered: number
  nonTrivialClues: number
  zeroClues: number
  overlappingCluePairs: number
}

export type GeneratedPlayPuzzle = PlayPuzzle & {
  generator: {
    seed: number | string
    attempts: number
    uniquenessSearchNodes: number
    difficulty: GeneratedDifficultyEstimate
    curation: GeneratedCurationEstimate
  }
}

const DEFAULT_ROWS = 7
const DEFAULT_COLS = 7
const DEFAULT_MAX_ATTEMPTS = 50
const DEFAULT_CURATION_CANDIDATES = 1
const DEFAULT_CLUE_VARIANTS_PER_LAYOUT = 1
const DEFAULT_MAX_SOLVER_NODES = 10_000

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
  const attempts = 50
  const maxSearchSteps = total * 80

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const start: Point = {
      row: Math.floor(random() * rows),
      col: Math.floor(random() * cols),
    }
    const path: Point[] = [start]
    const visited = new Set([cellIndex(start.row, start.col, cols)])
    let searchSteps = 0

    const dfs = (current: Point): boolean => {
      searchSteps += 1
      if (searchSteps > maxSearchSteps) return false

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

const countEligibleCellsInDirection = (
  rows: number,
  cols: number,
  start: Point,
  dir: Direction,
  clueIndexes: Set<number>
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
    if (!clueIndexes.has(cellIndex(row, col, cols))) count += 1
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
  clueIndexes: Set<number>,
  rows: number,
  cols: number,
  random: Random
) => {
  const weightedDirections = directions.flatMap((dir) => {
    const rayLength = countEligibleCellsInDirection(
      rows,
      cols,
      point,
      dir,
      clueIndexes
    )
    if (rayLength === 0) return []

    const wallCount = countWallsInDirection(
      wallIndexes,
      rows,
      cols,
      point,
      dir
    )
    const isNonTrivial = wallCount > 0 && wallCount < rayLength
    const weight = isNonTrivial
      ? 12 + rayLength * 2
      : wallCount > 0
        ? 3
        : 1
    return Array.from({ length: weight }, () => dir)
  })
  const choices = weightedDirections.length > 0 ? weightedDirections : directions

  return choices[Math.floor(random() * choices.length)]
}

const buildClues = (
  offLoopIndexes: number[],
  wallIndexes: Set<number>,
  rows: number,
  cols: number,
  random: Random
): PuzzleClue[] => {
  const clueIndexes = new Set(
    offLoopIndexes.filter((index) => !wallIndexes.has(index))
  )

  return Array.from(clueIndexes)
    .map((index) => {
      const point = pointFromIndex(index, cols)
      const dir = chooseDirection(
        point,
        wallIndexes,
        clueIndexes,
        rows,
        cols,
        random
      )
      return {
        ...point,
        dir,
        count: countWallsInDirection(wallIndexes, rows, cols, point, dir),
      }
    })
}

const clueRayIndexes = (
  clue: PuzzleClue,
  rows: number,
  cols: number,
  clueIndexes: Set<number>
) => {
  const indexes: number[] = []
  let row = clue.row
  let col = clue.col

  while (true) {
    if (clue.dir === 'up') row -= 1
    if (clue.dir === 'right') col += 1
    if (clue.dir === 'down') row += 1
    if (clue.dir === 'left') col -= 1
    if (!inBounds(row, col, rows, cols)) break

    const index = cellIndex(row, col, cols)
    if (!clueIndexes.has(index)) indexes.push(index)
  }

  return indexes
}

type PuzzleQuality = Omit<GeneratedCurationEstimate, 'candidatesConsidered'>

const assessPuzzleQuality = (
  puzzle: PlayPuzzle,
  difficulty: GeneratedDifficultyEstimate
): PuzzleQuality => {
  const clueIndexes = new Set(
    puzzle.clues.map((clue) => cellIndex(clue.row, clue.col, puzzle.cols))
  )
  const rays = puzzle.clues.map((clue) =>
    clueRayIndexes(clue, puzzle.rows, puzzle.cols, clueIndexes)
  )
  const nonTrivialClues = puzzle.clues.filter((clue, index) => {
    const rayLength = rays[index].length
    return clue.count > 0 && clue.count < rayLength
  }).length
  const zeroClues = puzzle.clues.filter((clue) => clue.count === 0).length
  let overlappingCluePairs = 0

  for (let first = 0; first < rays.length; first += 1) {
    const firstRay = new Set(rays[first])
    for (let second = first + 1; second < rays.length; second += 1) {
      if (rays[second].some((index) => firstRay.has(index))) {
        overlappingCluePairs += 1
      }
    }
  }

  const clueCount = Math.max(1, puzzle.clues.length)
  const nonTrivialRatio = nonTrivialClues / clueCount
  const zeroRatio = zeroClues / clueCount
  const overlapRatio = Math.min(1, overlappingCluePairs / clueCount)
  const directionVariety =
    new Set(puzzle.clues.map((clue) => clue.dir)).size / directions.length
  const searchDepth = Math.min(12, difficulty.searchDecisionDepth)
  const searchBreadth = Math.min(8, Math.log2(difficulty.searchNodes + 1))
  const score =
    nonTrivialRatio * 50 -
    zeroRatio * 25 +
    overlapRatio * 12 +
    directionVariety * 6 +
    searchDepth * 4 +
    searchBreadth

  return {
    rating: 'heuristic',
    score: Math.round(score * 100) / 100,
    nonTrivialClues,
    zeroClues,
    overlappingCluePairs,
  }
}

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
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS
  const curationCandidates = Math.max(
    1,
    options.curationCandidates ?? DEFAULT_CURATION_CANDIDATES
  )
  const clueVariantsPerLayout = Math.max(
    1,
    options.clueVariantsPerLayout ?? DEFAULT_CLUE_VARIANTS_PER_LAYOUT
  )
  const minLoopCoverage = options.minLoopCoverage ?? 0.52
  const maxLoopCoverage = options.maxLoopCoverage ?? 0.72
  const maxSolverNodes = options.maxSolverNodes ?? DEFAULT_MAX_SOLVER_NODES
  const candidates: Array<{
    puzzle: PlayPuzzle
    uniquenessSearchNodes: number
    difficulty: GeneratedDifficultyEstimate
    quality: PuzzleQuality
  }> = []
  const seenClueSignatures = new Set<string>()
  let attempts = 0

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    attempts = attempt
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

    for (
      let variant = 1;
      variant <= clueVariantsPerLayout;
      variant += 1
    ) {
      const clues = buildClues(
        offLoopIndexes,
        wallIndexes,
        rows,
        cols,
        random
      )
      if (clues.length < 2) continue

      const clueSignature = clues
        .map(
          (clue) =>
            `${clue.row},${clue.col},${clue.dir},${clue.count}`
        )
        .join('|')
      if (seenClueSignatures.has(clueSignature)) continue
      seenClueSignatures.add(clueSignature)

      const puzzle: PlayPuzzle = {
        id: `generated-${String(seed)}-${attempt}-${variant}`,
        title: `Generated ${rows}x${cols}`,
        difficulty: 'easy',
        rows,
        cols,
        clues,
        solution: {
          walls: Array.from(wallIndexes, (index) =>
            pointFromIndex(index, cols)
          ),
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
      candidates.push({
        puzzle,
        uniquenessSearchNodes: uniqueness.nodes,
        difficulty,
        quality: assessPuzzleQuality(puzzle, difficulty),
      })

      if (candidates.length >= curationCandidates) break
    }

    if (candidates.length >= curationCandidates) break
  }

  const selected = candidates.reduce<
    (typeof candidates)[number] | undefined
  >((best, candidate) => {
    if (!best || candidate.quality.score > best.quality.score) {
      return candidate
    }
    return best
  }, undefined)

  if (selected) {
    return {
      ...selected.puzzle,
      difficulty: selected.difficulty.label,
      generator: {
        seed,
        attempts,
        uniquenessSearchNodes: selected.uniquenessSearchNodes,
        difficulty: selected.difficulty,
        curation: {
          ...selected.quality,
          candidatesConsidered: candidates.length,
        },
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
