import { cellIndex, createCells, createEdges, edgeIndexBetween } from './grid'
import { type Cell, type Direction, type Point } from './types'

export type PuzzleClue = Point & {
  dir: Direction
  count: number
}

export type PuzzleSolution = {
  walls: Point[]
  loop: Point[]
}

export type PlayPuzzle = {
  id: string
  title: string
  difficulty: 'unknown' | 'starter' | 'easy' | 'medium' | 'hard'
  rows: number
  cols: number
  clues: PuzzleClue[]
  solution?: PuzzleSolution
}

export type SolvedPlayPuzzle = PlayPuzzle & {
  solution: PuzzleSolution
}

const perimeterLoop = (rows: number, cols: number): Point[] => {
  const loop: Point[] = []
  for (let col = 0; col < cols; col += 1) loop.push({ row: 0, col })
  for (let row = 1; row < rows; row += 1) loop.push({ row, col: cols - 1 })
  for (let col = cols - 2; col >= 0; col -= 1) {
    loop.push({ row: rows - 1, col })
  }
  for (let row = rows - 2; row > 0; row -= 1) loop.push({ row, col: 0 })
  return loop
}

export const starterPuzzles: SolvedPlayPuzzle[] = [
  {
    id: 'ringlet',
    title: 'Ringlet',
    difficulty: 'starter',
    rows: 5,
    cols: 5,
    clues: [
      { row: 1, col: 1, dir: 'right', count: 1 },
      { row: 1, col: 3, dir: 'left', count: 1 },
      { row: 2, col: 2, dir: 'up', count: 1 },
      { row: 3, col: 1, dir: 'right', count: 1 },
      { row: 3, col: 3, dir: 'left', count: 1 },
    ],
    solution: {
      walls: [
        { row: 1, col: 2 },
        { row: 2, col: 1 },
        { row: 2, col: 3 },
        { row: 3, col: 2 },
      ],
      loop: perimeterLoop(5, 5),
    },
  },
  {
    id: 'side-pocket',
    title: 'Side Pocket',
    difficulty: 'easy',
    rows: 5,
    cols: 6,
    clues: [
      { row: 3, col: 2, dir: 'left', count: 1 },
      { row: 3, col: 4, dir: 'left', count: 2 },
    ],
    solution: {
      walls: [
        { row: 3, col: 1 },
        { row: 3, col: 3 },
      ],
      loop: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 2 },
        { row: 0, col: 3 },
        { row: 0, col: 4 },
        { row: 0, col: 5 },
        { row: 1, col: 5 },
        { row: 2, col: 5 },
        { row: 3, col: 5 },
        { row: 4, col: 5 },
        { row: 4, col: 4 },
        { row: 4, col: 3 },
        { row: 4, col: 2 },
        { row: 4, col: 1 },
        { row: 4, col: 0 },
        { row: 3, col: 0 },
        { row: 2, col: 0 },
        { row: 2, col: 1 },
        { row: 2, col: 2 },
        { row: 2, col: 3 },
        { row: 2, col: 4 },
        { row: 1, col: 4 },
        { row: 1, col: 3 },
        { row: 1, col: 2 },
        { row: 1, col: 1 },
        { row: 1, col: 0 },
      ],
    },
  },
]

export const createPuzzleCells = (puzzle: PlayPuzzle): Cell[] => {
  const cells = createCells(puzzle.rows, puzzle.cols)
  puzzle.clues.forEach((clue) => {
    cells[cellIndex(clue.row, clue.col, puzzle.cols)] = {
      kind: 'clue',
      dir: clue.dir,
      count: clue.count,
    }
  })
  return cells
}

export const createSolutionState = (puzzle: SolvedPlayPuzzle) => {
  const cells = createPuzzleCells(puzzle)
  const edges = createEdges(puzzle.rows, puzzle.cols)

  puzzle.solution.walls.forEach((wall) => {
    cells[cellIndex(wall.row, wall.col, puzzle.cols)] = { kind: 'wall' }
  })

  puzzle.solution.loop.forEach((point, index) => {
    cells[cellIndex(point.row, point.col, puzzle.cols)] = { kind: 'path' }
    const next = puzzle.solution.loop[(index + 1) % puzzle.solution.loop.length]
    edges[edgeIndexBetween(point, next, puzzle.rows, puzzle.cols)] = true
  })

  return { cells, edges }
}
