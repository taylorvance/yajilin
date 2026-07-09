import { inBounds } from './grid'
import { type PlayPuzzle, type PuzzleClue } from './puzzles'
import { directions, type Direction } from './types'

const FORMAT_VERSION = 1
const MIN_SIZE = 3
const MAX_SIZE = 25
const BASE64URL_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

const directionIndexes = new Map<Direction, number>(
  directions.map((direction, index) => [direction, index]),
)

const writeVarint = (bytes: number[], value: number) => {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Puzzle URL contains an invalid integer.')
  }

  let remaining = value
  do {
    const next = remaining % 128
    remaining = Math.floor(remaining / 128)
    bytes.push(remaining > 0 ? next | 0x80 : next)
  } while (remaining > 0)
}

const readVarint = (bytes: number[], offset: number) => {
  let value = 0
  let multiplier = 1
  let index = offset

  while (index < bytes.length && index - offset < 8) {
    const byte = bytes[index]
    value += (byte & 0x7f) * multiplier
    index += 1

    if ((byte & 0x80) === 0) {
      if (!Number.isSafeInteger(value)) {
        throw new Error('Puzzle URL integer is too large.')
      }
      return { offset: index, value }
    }

    multiplier *= 128
  }

  throw new Error('Puzzle URL contains a truncated integer.')
}

const encodeBase64Url = (bytes: number[]) => {
  let encoded = ''

  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index]
    const second = bytes[index + 1]
    const third = bytes[index + 2]
    const value = (first << 16) | ((second ?? 0) << 8) | (third ?? 0)

    encoded += BASE64URL_ALPHABET[(value >>> 18) & 0x3f]
    encoded += BASE64URL_ALPHABET[(value >>> 12) & 0x3f]
    if (second !== undefined) {
      encoded += BASE64URL_ALPHABET[(value >>> 6) & 0x3f]
    }
    if (third !== undefined) {
      encoded += BASE64URL_ALPHABET[value & 0x3f]
    }
  }

  return encoded
}

const decodeBase64Url = (encoded: string) => {
  if (
    encoded.length === 0 ||
    encoded.length % 4 === 1 ||
    !/^[A-Za-z0-9_-]+$/.test(encoded)
  ) {
    throw new Error('Puzzle URL is not valid base64url.')
  }

  const bytes: number[] = []

  for (let index = 0; index < encoded.length; index += 4) {
    const chunk = encoded.slice(index, index + 4)
    const values = Array.from(chunk, (character) =>
      BASE64URL_ALPHABET.indexOf(character),
    )
    const value =
      (values[0] << 18) |
      (values[1] << 12) |
      ((values[2] ?? 0) << 6) |
      (values[3] ?? 0)

    bytes.push((value >>> 16) & 0xff)
    if (chunk.length >= 3) bytes.push((value >>> 8) & 0xff)
    if (chunk.length === 4) bytes.push(value & 0xff)
  }

  if (encodeBase64Url(bytes) !== encoded) {
    throw new Error('Puzzle URL is not canonically encoded.')
  }

  return bytes
}

const rayLength = (
  clue: PuzzleClue,
  rows: number,
  cols: number,
  clueIndexes: Set<number>,
) => {
  let length = 0
  let row = clue.row
  let col = clue.col

  while (true) {
    if (clue.dir === 'up') row -= 1
    if (clue.dir === 'right') col += 1
    if (clue.dir === 'down') row += 1
    if (clue.dir === 'left') col -= 1
    if (!inBounds(row, col, rows, cols)) break
    if (!clueIndexes.has(row * cols + col)) length += 1
  }

  return length
}

const validatePuzzleDefinition = (
  rows: number,
  cols: number,
  clues: PuzzleClue[],
) => {
  if (
    !Number.isInteger(rows) ||
    !Number.isInteger(cols) ||
    rows < MIN_SIZE ||
    cols < MIN_SIZE ||
    rows > MAX_SIZE ||
    cols > MAX_SIZE
  ) {
    throw new Error(
      `Puzzle dimensions must be between ${MIN_SIZE} and ${MAX_SIZE}.`,
    )
  }

  if (clues.length === 0 || clues.length > rows * cols) {
    throw new Error('Puzzle URL contains an invalid clue count.')
  }

  const clueIndexes = new Set<number>()

  clues.forEach((clue) => {
    if (
      !inBounds(clue.row, clue.col, rows, cols) ||
      !Number.isInteger(clue.count) ||
      clue.count < 0 ||
      !directionIndexes.has(clue.dir)
    ) {
      throw new Error('Puzzle URL contains an invalid clue.')
    }

    const index = clue.row * cols + clue.col
    if (clueIndexes.has(index)) {
      throw new Error('Puzzle URL contains duplicate clue cells.')
    }
    clueIndexes.add(index)
  })

  clues.forEach((clue) => {
    if (clue.count > rayLength(clue, rows, cols, clueIndexes)) {
      throw new Error('Puzzle URL contains an impossible clue count.')
    }
  })
}

export const encodePlayPuzzle = (
  puzzle: Pick<PlayPuzzle, 'rows' | 'cols' | 'clues'>,
) => {
  validatePuzzleDefinition(puzzle.rows, puzzle.cols, puzzle.clues)

  const clues = puzzle.clues
    .slice()
    .sort(
      (left, right) =>
        left.row * puzzle.cols +
        left.col -
        (right.row * puzzle.cols + right.col),
    )
  const bytes: number[] = []

  writeVarint(bytes, FORMAT_VERSION)
  writeVarint(bytes, puzzle.rows)
  writeVarint(bytes, puzzle.cols)
  writeVarint(bytes, clues.length)

  let previousIndex = -1
  clues.forEach((clue) => {
    const index = clue.row * puzzle.cols + clue.col
    const directionIndex = directionIndexes.get(clue.dir)
    if (directionIndex === undefined) {
      throw new Error('Puzzle contains an invalid clue direction.')
    }

    writeVarint(bytes, index - previousIndex)
    writeVarint(bytes, clue.count * directions.length + directionIndex)
    previousIndex = index
  })

  return encodeBase64Url(bytes)
}

export const decodePlayPuzzle = (encoded: string): PlayPuzzle => {
  const bytes = decodeBase64Url(encoded)
  let offset = 0

  const readNext = () => {
    const decoded = readVarint(bytes, offset)
    offset = decoded.offset
    return decoded.value
  }

  const version = readNext()
  if (version !== FORMAT_VERSION) {
    throw new Error(`Unsupported puzzle URL version: ${version}.`)
  }

  const rows = readNext()
  const cols = readNext()
  const clueCount = readNext()
  const clues: PuzzleClue[] = []
  let previousIndex = -1

  for (let clueIndex = 0; clueIndex < clueCount; clueIndex += 1) {
    const index = previousIndex + readNext()
    const packedClue = readNext()
    const direction = directions[packedClue % directions.length]

    if (index <= previousIndex || index >= rows * cols || !direction) {
      throw new Error('Puzzle URL contains an invalid clue position.')
    }

    clues.push({
      row: Math.floor(index / cols),
      col: index % cols,
      dir: direction,
      count: Math.floor(packedClue / directions.length),
    })
    previousIndex = index
  }

  if (offset !== bytes.length) {
    throw new Error('Puzzle URL contains trailing data.')
  }

  validatePuzzleDefinition(rows, cols, clues)

  return {
    id: `shared-${encoded}`,
    title: `Shared ${rows}x${cols}`,
    difficulty: 'unknown',
    rows,
    cols,
    clues,
  }
}
