export type Direction = 'up' | 'right' | 'down' | 'left'
export type Cell =
  | { kind: 'empty' }
  | { kind: 'wall' }
  | { kind: 'path' }
  | { kind: 'clue'; dir: Direction; count: number }

export type PuzzleData = {
  rows: number
  cols: number
  cells: Cell[]
  edges: boolean[]
}

export type Point = { row: number; col: number }

export const directionSymbols: Record<Direction, string> = {
  up: '^',
  right: '>',
  down: 'v',
  left: '<',
}

export const directions: Direction[] = ['up', 'right', 'down', 'left']
