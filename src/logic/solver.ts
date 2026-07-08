import { cellIndex, createEdges, edgeIndexBetween, inBounds } from './grid'
import { type PuzzleClue } from './puzzles'
import { type Point } from './types'

type SolverPuzzle = {
  rows: number
  cols: number
  clues: PuzzleClue[]
}

export type SolverSolution = {
  walls: Point[]
  loop: Point[]
  edges: boolean[]
}

export type SolutionCountOptions = {
  maxSolutions?: number
  maxNodes?: number
  collectSolutions?: boolean
}

export type SolutionCountResult = {
  count: number
  solutions: SolverSolution[]
  nodes: number
  wallAssignments: number
  loopCandidates: number
  maxDecisionDepth: number
  truncated: boolean
}

type ClueConstraint = {
  count: number
  indexes: number[]
}

const UNKNOWN = 0
const PATH = 1
const WALL = 2
const CLUE = 3

type SearchCell =
  | typeof UNKNOWN
  | typeof PATH
  | typeof WALL
  | typeof CLUE

const emptyResult = (): SolutionCountResult => ({
  count: 0,
  solutions: [],
  nodes: 0,
  wallAssignments: 0,
  loopCandidates: 0,
  maxDecisionDepth: 0,
  truncated: false,
})

const pointFromIndex = (index: number, cols: number): Point => ({
  row: Math.floor(index / cols),
  col: index % cols,
})

const neighborIndexes = (index: number, rows: number, cols: number) => {
  const point = pointFromIndex(index, cols)
  const neighbors: number[] = []
  if (point.row > 0) neighbors.push(cellIndex(point.row - 1, point.col, cols))
  if (point.row < rows - 1) {
    neighbors.push(cellIndex(point.row + 1, point.col, cols))
  }
  if (point.col > 0) neighbors.push(cellIndex(point.row, point.col - 1, cols))
  if (point.col < cols - 1) {
    neighbors.push(cellIndex(point.row, point.col + 1, cols))
  }
  return neighbors
}

const buildNeighborTable = (rows: number, cols: number) =>
  Array.from({ length: rows * cols }, (_, index) =>
    neighborIndexes(index, rows, cols)
  )

const rayIndexes = (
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

const buildSearchContext = (puzzle: SolverPuzzle) => {
  const clueIndexes = new Set<number>()

  for (const clue of puzzle.clues) {
    if (!inBounds(clue.row, clue.col, puzzle.rows, puzzle.cols)) return null

    const index = cellIndex(clue.row, clue.col, puzzle.cols)
    if (clueIndexes.has(index)) return null
    clueIndexes.add(index)
  }

  const constraints: ClueConstraint[] = puzzle.clues.map((clue) => ({
    count: clue.count,
    indexes: rayIndexes(clue, puzzle.rows, puzzle.cols, clueIndexes),
  }))

  if (
    constraints.some(
      (constraint) =>
        constraint.count < 0 || constraint.count > constraint.indexes.length
    )
  ) {
    return null
  }

  const initialState: SearchCell[] = Array.from(
    { length: puzzle.rows * puzzle.cols },
    (_, index) => (clueIndexes.has(index) ? CLUE : UNKNOWN)
  )
  const clueMembershipCounts = Array.from(
    { length: puzzle.rows * puzzle.cols },
    () => 0
  )

  constraints.forEach((constraint) => {
    constraint.indexes.forEach((index) => {
      clueMembershipCounts[index] += 1
    })
  })

  return {
    constraints,
    clueMembershipCounts,
    initialState,
    neighbors: buildNeighborTable(puzzle.rows, puzzle.cols),
  }
}

const setState = (
  state: SearchCell[],
  index: number,
  value: typeof PATH | typeof WALL,
  neighbors: number[][]
) => {
  const current = state[index]
  if (current === value) return true
  if (current !== UNKNOWN) return false

  if (
    value === WALL &&
    neighbors[index].some((neighbor) => state[neighbor] === WALL)
  ) {
    return false
  }

  state[index] = value
  return true
}

const propagate = (
  state: SearchCell[],
  constraints: ClueConstraint[],
  neighbors: number[][]
) => {
  let changed = true

  while (changed) {
    changed = false

    for (const constraint of constraints) {
      let wallCount = 0
      const unknownIndexes: number[] = []

      for (const index of constraint.indexes) {
        if (state[index] === WALL) wallCount += 1
        if (state[index] === UNKNOWN) unknownIndexes.push(index)
      }

      if (
        wallCount > constraint.count ||
        wallCount + unknownIndexes.length < constraint.count
      ) {
        return null
      }

      if (wallCount === constraint.count) {
        for (const index of unknownIndexes) {
          if (!setState(state, index, PATH, neighbors)) return null
          changed = true
        }
      } else if (wallCount + unknownIndexes.length === constraint.count) {
        for (const index of unknownIndexes) {
          if (!setState(state, index, WALL, neighbors)) return null
          changed = true
        }
      }
    }

    for (let index = 0; index < state.length; index += 1) {
      if (state[index] !== WALL) continue

      for (const neighbor of neighbors[index]) {
        if (state[neighbor] !== UNKNOWN) continue
        if (!setState(state, neighbor, PATH, neighbors)) return null
        changed = true
      }
    }

    for (let index = 0; index < state.length; index += 1) {
      if (state[index] !== PATH) continue

      const possibleNeighbors = neighbors[index].filter(
        (neighbor) =>
          state[neighbor] !== WALL && state[neighbor] !== CLUE
      )
      if (possibleNeighbors.length < 2) return null

      if (possibleNeighbors.length === 2) {
        for (const neighbor of possibleNeighbors) {
          if (state[neighbor] !== UNKNOWN) continue
          if (!setState(state, neighbor, PATH, neighbors)) return null
          changed = true
        }
      }
    }
  }

  return state
}

const chooseUnknownIndex = (
  state: SearchCell[],
  clueMembershipCounts: number[],
  neighbors: number[][]
) => {
  let bestIndex = -1
  let bestScore = -1

  for (let index = 0; index < state.length; index += 1) {
    if (state[index] !== UNKNOWN) continue

    const pathNeighborCount = neighbors[index].filter(
      (neighbor) => state[neighbor] === PATH
    ).length
    const score = clueMembershipCounts[index] * 4 + pathNeighborCount

    if (score > bestScore) {
      bestIndex = index
      bestScore = score
    }
  }

  return bestIndex
}

const isConnected = (indexes: number[], adjacency: Map<number, number[]>) => {
  const seed = indexes[0]
  if (seed === undefined) return false

  const visited = new Set([seed])
  const stack = [seed]

  while (stack.length > 0) {
    const current = stack.pop()
    if (current === undefined) break

    for (const neighbor of adjacency.get(current) ?? []) {
      if (visited.has(neighbor)) continue
      visited.add(neighbor)
      stack.push(neighbor)
    }
  }

  return visited.size === indexes.length
}

const edgeSignatureForLoop = (loop: number[], rows: number, cols: number) => {
  const edgeIndexes = loop.map((index, loopIndex) => {
    const next = loop[(loopIndex + 1) % loop.length]
    return edgeIndexBetween(
      pointFromIndex(index, cols),
      pointFromIndex(next, cols),
      rows,
      cols
    )
  })
  return edgeIndexes.sort((a, b) => a - b).join(',')
}

const walkDegreeTwoLoop = (
  start: number,
  adjacency: Map<number, number[]>,
  expectedLength: number
) => {
  const loop = [start]
  let previous = -1
  let current = start

  while (true) {
    const next = (adjacency.get(current) ?? []).find(
      (candidate) => candidate !== previous
    )
    if (next === undefined) return null
    if (next === start) {
      return loop.length === expectedLength ? loop : null
    }
    if (loop.includes(next)) return null

    loop.push(next)
    previous = current
    current = next
  }
}

const enumerateLoops = (
  pathIndexes: number[],
  rows: number,
  cols: number,
  neighbors: number[][],
  limit: number
) => {
  if (pathIndexes.length < 4 || pathIndexes.length % 2 !== 0) return []

  const pathSet = new Set(pathIndexes)
  const adjacency = new Map<number, number[]>()

  for (const index of pathIndexes) {
    const pathNeighbors = neighbors[index].filter((neighbor) =>
      pathSet.has(neighbor)
    )
    if (pathNeighbors.length < 2) return []
    adjacency.set(index, pathNeighbors)
  }

  if (!isConnected(pathIndexes, adjacency)) return []

  const start = Math.min(...pathIndexes)
  const signatures = new Set<string>()
  const loops: number[][] = []

  if (
    pathIndexes.every((index) => (adjacency.get(index) ?? []).length === 2)
  ) {
    const loop = walkDegreeTwoLoop(start, adjacency, pathIndexes.length)
    if (loop) return [loop]
    return []
  }

  const visited = new Set([start])
  const loop = [start]

  const addLoop = () => {
    const signature = edgeSignatureForLoop(loop, rows, cols)
    if (signatures.has(signature)) return
    signatures.add(signature)
    loops.push(loop.slice())
  }

  const search = (current: number) => {
    if (loops.length >= limit) return

    if (loop.length === pathIndexes.length) {
      if ((adjacency.get(current) ?? []).includes(start)) addLoop()
      return
    }

    const candidates = (adjacency.get(current) ?? [])
      .filter((neighbor) => !visited.has(neighbor))
      .sort(
        (a, b) =>
          (adjacency.get(a) ?? []).length -
            (adjacency.get(b) ?? []).length || a - b
      )

    for (const next of candidates) {
      visited.add(next)
      loop.push(next)
      search(next)
      loop.pop()
      visited.delete(next)

      if (loops.length >= limit) return
    }
  }

  search(start)
  return loops
}

const createEdgesFromLoop = (loop: Point[], rows: number, cols: number) => {
  const edges = createEdges(rows, cols)

  loop.forEach((point, index) => {
    const next = loop[(index + 1) % loop.length]
    edges[edgeIndexBetween(point, next, rows, cols)] = true
  })

  return edges
}

export const countPuzzleSolutions = (
  puzzle: SolverPuzzle,
  options: SolutionCountOptions = {}
): SolutionCountResult => {
  const context = buildSearchContext(puzzle)
  if (!context) return emptyResult()

  const maxSolutions = options.maxSolutions ?? 2
  const maxNodes = options.maxNodes ?? 100_000
  const collectSolutions = options.collectSolutions ?? true
  const result = emptyResult()

  const recordCompleteState = (state: SearchCell[]) => {
    result.wallAssignments += 1

    const pathIndexes: number[] = []
    const walls: Point[] = []

    state.forEach((cell, index) => {
      if (cell === PATH) pathIndexes.push(index)
      if (cell === WALL) walls.push(pointFromIndex(index, puzzle.cols))
    })

    const remainingLimit = maxSolutions - result.count
    const loops = enumerateLoops(
      pathIndexes,
      puzzle.rows,
      puzzle.cols,
      context.neighbors,
      remainingLimit
    )

    result.loopCandidates += loops.length
    result.count += loops.length

    if (collectSolutions) {
      loops.forEach((loopIndexes) => {
        const loop = loopIndexes.map((index) =>
          pointFromIndex(index, puzzle.cols)
        )
        result.solutions.push({
          walls,
          loop,
          edges: createEdgesFromLoop(loop, puzzle.rows, puzzle.cols),
        })
      })
    }
  }

  const search = (state: SearchCell[], decisionDepth: number) => {
    if (result.count >= maxSolutions || result.truncated) return

    result.nodes += 1
    if (result.nodes > maxNodes) {
      result.truncated = true
      return
    }

    result.maxDecisionDepth = Math.max(
      result.maxDecisionDepth,
      decisionDepth
    )

    const nextState = propagate(
      state.slice(),
      context.constraints,
      context.neighbors
    )
    if (!nextState) return

    const nextIndex = chooseUnknownIndex(
      nextState,
      context.clueMembershipCounts,
      context.neighbors
    )

    if (nextIndex < 0) {
      recordCompleteState(nextState)
      return
    }

    for (const value of [WALL, PATH] as const) {
      const branch = nextState.slice()
      if (!setState(branch, nextIndex, value, context.neighbors)) continue
      search(branch, decisionDepth + 1)

      if (result.count >= maxSolutions || result.truncated) return
    }
  }

  search(context.initialState, 0)
  return result
}
