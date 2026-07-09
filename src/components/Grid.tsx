import {
  cellIndex,
  edgeEndpoints,
  incidentEdgeIndexes,
} from '../logic/grid'
import {
  FaArrowDown,
  FaArrowLeft,
  FaArrowRight,
  FaArrowUp,
} from 'react-icons/fa'
import { type Cell, type Direction, type Point } from '../logic/types'
import { type ClueStatus } from '../logic/validation'

type GridProps = {
  rows: number
  cols: number
  cells: Cell[]
  edges: boolean[]
  clueStatuses: (ClueStatus | null)[]
  incorrectWallIndexes: Set<number>
  isSolved: boolean
  onCellClick: (row: number, col: number) => void
  onCellPointerDown: (
    row: number,
    col: number,
    button: number,
    pointerId: number
  ) => void
  onCellPointerMove: (row: number, col: number, pointerId: number) => void
}

const directionFromTo = (from: Point, to: Point): Direction => {
  if (to.row < from.row) return 'up'
  if (to.row > from.row) return 'down'
  if (to.col < from.col) return 'left'
  return 'right'
}

const clueDirectionIcons: Record<Direction, typeof FaArrowUp> = {
  up: FaArrowUp,
  right: FaArrowRight,
  down: FaArrowDown,
  left: FaArrowLeft,
}

const getPathDirections = (
  row: number,
  col: number,
  rows: number,
  cols: number,
  edges: boolean[]
) =>
  incidentEdgeIndexes(row, col, rows, cols)
    .filter((edgeIndex) => edges[edgeIndex])
    .map((edgeIndex) => {
      const [a, b] = edgeEndpoints(edgeIndex, rows, cols)
      const current = { row, col }
      const next = a.row === row && a.col === col ? b : a
      return directionFromTo(current, next)
    })

const Grid = ({
  rows,
  cols,
  cells,
  edges,
  clueStatuses,
  incorrectWallIndexes,
  isSolved,
  onCellClick,
  onCellPointerDown,
  onCellPointerMove,
}: GridProps) => {
  return (
    <section
      className={`board ${isSolved ? 'solved' : ''}`}
      style={{
        gridTemplateColumns: `repeat(${cols}, var(--cell-size))`,
      }}
      aria-label={isSolved ? 'Yajilin board, solved' : 'Yajilin board'}
      onPointerMove={(event) => {
        const hitElement = document.elementFromPoint(
          event.clientX,
          event.clientY
        )
        if (!(hitElement instanceof Element)) return

        const cellElement = hitElement.closest<HTMLElement>(
          '.cell[data-row][data-col]'
        )
        if (!cellElement || !event.currentTarget.contains(cellElement)) return

        const row = Number(cellElement.dataset.row)
        const col = Number(cellElement.dataset.col)
        if (!Number.isInteger(row) || !Number.isInteger(col)) return

        onCellPointerMove(row, col, event.pointerId)
      }}
    >
      {Array.from({ length: rows }).map((_, row) =>
        Array.from({ length: cols }).map((__, col) => {
          const index = cellIndex(row, col, cols)
          const cell = cells[index]
          const ClueDirectionIcon =
            cell.kind === 'clue' ? clueDirectionIcons[cell.dir] : null
          const pathDirections =
            cell.kind === 'path'
              ? getPathDirections(row, col, rows, cols, edges)
              : []
          const clueStatus = cell.kind === 'clue' ? clueStatuses[index] : null
          const className = [
            'cell',
            cell.kind,
            clueStatus ? `clue-${clueStatus}` : '',
            cell.kind === 'wall' && incorrectWallIndexes.has(index)
              ? 'wall-incorrect'
              : '',
            ...pathDirections.map((dir) => `path-${dir}`),
          ]
            .filter(Boolean)
            .join(' ')

          return (
            <button
              key={`${row}-${col}`}
              type="button"
              className={className}
              data-row={row}
              data-col={col}
              onClick={() => onCellClick(row, col)}
              onPointerDown={(event) =>
                onCellPointerDown(row, col, event.button, event.pointerId)
              }
            >
              {cell.kind === 'path' && (
                <span className="path-mark" aria-hidden="true">
                  {pathDirections.map((dir) => (
                    <span key={dir} className={`path-arm ${dir}`} />
                  ))}
                  <span className="path-core" />
                </span>
              )}

              {cell.kind === 'clue' && (
                <span className="clue">
                  {ClueDirectionIcon && (
                    <ClueDirectionIcon
                      aria-hidden="true"
                      className="arrow"
                    />
                  )}
                  <span>{cell.count}</span>
                </span>
              )}
            </button>
          )
        })
      )}
    </section>
  )
}

export default Grid
