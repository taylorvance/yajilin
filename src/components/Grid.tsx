import { type Cell } from '../logic/types'

type GridProps = {
  rows: number
  cols: number
  cells: Cell[]
  edges: boolean[]
  selected: { row: number; col: number } | null
  gridTemplateColumns: string
  gridTemplateRows: string
  directionSymbols: Record<'up' | 'right' | 'down' | 'left', string>
  onCellClick: (row: number, col: number) => void
  onEdgePointerDown: (index: number) => void
  onEdgePointerEnter: (index: number) => void
  cellIndex: (row: number, col: number, cols: number) => number
}

const Grid = ({
  rows,
  cols,
  cells,
  edges,
  selected,
  gridTemplateColumns,
  gridTemplateRows,
  directionSymbols,
  onCellClick,
  onEdgePointerDown,
  onEdgePointerEnter,
  cellIndex,
}: GridProps) => {
  return (
    <section className="grid-wrap">
      <div
        className="grid"
        style={{
          gridTemplateColumns,
          gridTemplateRows,
        }}
      >
        {Array.from({ length: rows }).map((_, row) =>
          Array.from({ length: cols }).map((__, col) => {
            const index = cellIndex(row, col, cols)
            const cell = cells[index]
            const isSelected = selected?.row === row && selected?.col === col
            return (
              <button
                key={`cell-${row}-${col}`}
                type="button"
                className={`cell ${cell.kind} ${isSelected ? 'selected' : ''}`}
                style={{
                  gridRow: row * 2 + 1,
                  gridColumn: col * 2 + 1,
                }}
                onClick={() => onCellClick(row, col)}
              >
                {cell.kind === 'path' && <span className="dot" />}
                {cell.kind === 'clue' && (
                  <span className="clue">
                    <span className="arrow">
                      {directionSymbols[cell.dir]}
                    </span>
                    <span className="count">{cell.count}</span>
                  </span>
                )}
              </button>
            )
          })
        )}

        {Array.from({ length: rows }).map((_, row) =>
          Array.from({ length: cols - 1 }).map((__, col) => {
            const index = row * (cols - 1) + col
            const active = edges[index]
            return (
              <div
                key={`edge-h-${row}-${col}`}
                className={`edge horizontal ${active ? 'on' : ''}`}
                style={{
                  gridRow: row * 2 + 1,
                  gridColumn: col * 2 + 2,
                }}
                onPointerDown={(event) => {
                  event.preventDefault()
                  onEdgePointerDown(index)
                }}
                onPointerEnter={() => onEdgePointerEnter(index)}
              />
            )
          })
        )}

        {Array.from({ length: rows - 1 }).map((_, row) =>
          Array.from({ length: cols }).map((__, col) => {
            const index = rows * (cols - 1) + row * cols + col
            const active = edges[index]
            return (
              <div
                key={`edge-v-${row}-${col}`}
                className={`edge vertical ${active ? 'on' : ''}`}
                style={{
                  gridRow: row * 2 + 2,
                  gridColumn: col * 2 + 1,
                }}
                onPointerDown={(event) => {
                  event.preventDefault()
                  onEdgePointerDown(index)
                }}
                onPointerEnter={() => onEdgePointerEnter(index)}
              />
            )
          })
        )}
      </div>
    </section>
  )
}

export default Grid
