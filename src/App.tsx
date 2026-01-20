import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import {
  buildGridTemplate,
  cellIndex,
  createCells,
  createEdges,
  edgeEndpoints,
  incidentEdgeIndexes,
} from './logic/grid'
import { generatePuzzle } from './logic/generator'
import { validatePuzzle } from './logic/validation'
import {
  directionSymbols,
  directions,
  type Cell,
  type Direction,
  type PuzzleData,
} from './logic/types'

function App() {
  const [rows, setRows] = useState(10)
  const [cols, setCols] = useState(10)
  const [cells, setCells] = useState<Cell[]>(() => createCells(10, 10))
  const [edges, setEdges] = useState<boolean[]>(() => createEdges(10, 10))
  const [selected, setSelected] = useState<{ row: number; col: number } | null>(
    null
  )
  const [draftRows, setDraftRows] = useState(10)
  const [draftCols, setDraftCols] = useState(10)
  const [clueDir, setClueDir] = useState<Direction>('up')
  const [clueCount, setClueCount] = useState(0)
  const [ioValue, setIoValue] = useState('')
  const [ioMessage, setIoMessage] = useState<string | null>(null)
  const [loopCoverage, setLoopCoverage] = useState(0.55)
  const [wallDensity, setWallDensity] = useState(0.22)
  const [clueDensity, setClueDensity] = useState(0.25)
  const [ruleMessage, setRuleMessage] = useState<string | null>(null)

  const draggingRef = useRef(false)
  const dragModeRef = useRef<'draw' | 'erase' | null>(null)

  useEffect(() => {
    const handlePointerUp = () => {
      draggingRef.current = false
      dragModeRef.current = null
    }
    window.addEventListener('pointerup', handlePointerUp)
    return () => window.removeEventListener('pointerup', handlePointerUp)
  }, [])

  useEffect(() => {
    if (!selected) return
    const cell = cells[cellIndex(selected.row, selected.col, cols)]
    if (cell.kind === 'clue') {
      setClueDir(cell.dir)
      setClueCount(cell.count)
    }
  }, [selected, cells, cols])

  const gridTemplateColumns = useMemo(
    () => buildGridTemplate(cols),
    [cols]
  )
  const gridTemplateRows = useMemo(() => buildGridTemplate(rows), [rows])
  const ruleIssues = useMemo(
    () => validatePuzzle(cells, edges, rows, cols),
    [cells, edges, rows, cols]
  )

  const updateEdge = (index: number, value: boolean) => {
    setEdges((prev) => {
      if (prev[index] === value) return prev
      const next = prev.slice()
      next[index] = value
      return next
    })
  }

  const updateCell = (row: number, col: number, nextCell: Cell) => {
    const index = cellIndex(row, col, cols)
    setCells((prev) => {
      const next = prev.slice()
      next[index] = nextCell
      return next
    })
  }

  const cycleCell = (cell: Cell): Cell => {
    if (cell.kind === 'empty') return { kind: 'wall' }
    if (cell.kind === 'wall') return { kind: 'path' }
    if (cell.kind === 'path') return { kind: 'empty' }
    return { kind: 'empty' }
  }

  const canPlaceWall = (row: number, col: number) => {
    const neighbors = [
      { row: row - 1, col },
      { row: row + 1, col },
      { row, col: col - 1 },
      { row, col: col + 1 },
    ]
    for (const neighbor of neighbors) {
      if (
        neighbor.row < 0 ||
        neighbor.row >= rows ||
        neighbor.col < 0 ||
        neighbor.col >= cols
      ) {
        continue
      }
      const neighborCell = cells[cellIndex(neighbor.row, neighbor.col, cols)]
      if (neighborCell.kind === 'wall') return false
    }
    const incident = incidentEdgeIndexes(row, col, rows, cols)
    if (incident.some((edgeIndex) => edges[edgeIndex])) return false
    return true
  }

  const degreeForCell = (row: number, col: number) => {
    const incident = incidentEdgeIndexes(row, col, rows, cols)
    return incident.reduce(
      (count, edgeIndex) => count + (edges[edgeIndex] ? 1 : 0),
      0
    )
  }

  const handleCellClick = (row: number, col: number) => {
    setSelected({ row, col })
    const index = cellIndex(row, col, cols)
    const nextCell = cycleCell(cells[index])
    const incident = incidentEdgeIndexes(row, col, rows, cols)
    if (nextCell.kind === 'wall' && !canPlaceWall(row, col)) {
      setRuleMessage('Cannot place a wall adjacent to another wall or loop.')
      return
    }
    if (
      nextCell.kind === 'empty' &&
      incident.some((edgeIndex) => edges[edgeIndex])
    ) {
      setRuleMessage('Remove loop edges before clearing a path cell.')
      return
    }
    updateCell(row, col, nextCell)
    setRuleMessage(null)
  }

  const handleEdgePointerDown = (index: number) => {
    const [a, b] = edgeEndpoints(index, rows, cols)
    const aCell = cells[cellIndex(a.row, a.col, cols)]
    const bCell = cells[cellIndex(b.row, b.col, cols)]
    if (aCell.kind !== 'path' || bCell.kind !== 'path') {
      setRuleMessage('Edges can only connect path cells.')
      return
    }
    draggingRef.current = true
    const nextMode = edges[index] ? 'erase' : 'draw'
    if (
      nextMode === 'draw' &&
      (degreeForCell(a.row, a.col) >= 2 ||
        degreeForCell(b.row, b.col) >= 2)
    ) {
      setRuleMessage('Loop cells cannot exceed degree 2.')
      draggingRef.current = false
      return
    }
    dragModeRef.current = nextMode
    updateEdge(index, nextMode === 'draw')
    setRuleMessage(null)
  }

  const handleEdgePointerEnter = (index: number) => {
    if (!draggingRef.current || !dragModeRef.current) return
    const [a, b] = edgeEndpoints(index, rows, cols)
    const aCell = cells[cellIndex(a.row, a.col, cols)]
    const bCell = cells[cellIndex(b.row, b.col, cols)]
    if (aCell.kind !== 'path' || bCell.kind !== 'path') return
    if (
      dragModeRef.current === 'draw' &&
      (degreeForCell(a.row, a.col) >= 2 ||
        degreeForCell(b.row, b.col) >= 2)
    ) {
      return
    }
    updateEdge(index, dragModeRef.current === 'draw')
  }

  const applyResize = () => {
    const nextRows = Math.max(3, Math.min(25, Math.floor(draftRows)))
    const nextCols = Math.max(3, Math.min(25, Math.floor(draftCols)))
    setRows(nextRows)
    setCols(nextCols)
    setCells(createCells(nextRows, nextCols))
    setEdges(createEdges(nextRows, nextCols))
    setSelected(null)
    setRuleMessage(null)
  }

  const selectedCell =
    selected && cells[cellIndex(selected.row, selected.col, cols)]

  const exportPuzzle = () => {
    const payload: PuzzleData = {
      rows,
      cols,
      cells,
      edges,
    }
    const json = JSON.stringify(payload, null, 2)
    setIoValue(json)
    setIoMessage('Exported current puzzle to JSON.')
  }

  const importPuzzle = () => {
    try {
      const parsed = JSON.parse(ioValue) as PuzzleData
      const nextRows = Math.max(3, Math.min(25, Math.floor(parsed.rows)))
      const nextCols = Math.max(3, Math.min(25, Math.floor(parsed.cols)))
      if (!Number.isFinite(nextRows) || !Number.isFinite(nextCols)) {
        throw new Error('Invalid grid size.')
      }
      const expectedCells = nextRows * nextCols
      const expectedEdges = nextRows * (nextCols - 1) + (nextRows - 1) * nextCols
      if (!Array.isArray(parsed.cells) || parsed.cells.length !== expectedCells) {
        throw new Error('Cell array length mismatch.')
      }
      if (!Array.isArray(parsed.edges) || parsed.edges.length !== expectedEdges) {
        throw new Error('Edge array length mismatch.')
      }
      setRows(nextRows)
      setCols(nextCols)
      setDraftRows(nextRows)
      setDraftCols(nextCols)
      setCells(parsed.cells)
      setEdges(parsed.edges)
      setSelected(null)
      setIoMessage('Imported puzzle from JSON.')
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to import puzzle.'
      setIoMessage(message)
    }
  }

  const handleGenerate = () => {
    const safeCoverage = Math.max(0.25, Math.min(0.85, loopCoverage))
    const safeWall = Math.max(0, Math.min(0.6, wallDensity))
    const safeClue = Math.max(0, Math.min(0.6, clueDensity))
    let result = generatePuzzle(rows, cols, safeCoverage, safeWall, safeClue)
    let issues = validatePuzzle(result.cells, result.edges, rows, cols)
    let attempts = 0
    while (issues.length > 0 && attempts < 200) {
      result = generatePuzzle(rows, cols, safeCoverage, safeWall, safeClue)
      issues = validatePuzzle(result.cells, result.edges, rows, cols)
      attempts += 1
    }
    if (issues.length > 0) {
      setIoMessage('Generator failed to satisfy all rules. Try again.')
      return
    }
    setCells(result.cells)
    setEdges(result.edges)
    setSelected(null)
    setIoMessage('Generated a new puzzle draft.')
  }

  return (
    <div className="app">
      <header className="header">
        <div>
          <p className="eyebrow">Yajilin Studio</p>
          <h1>Loop-first Yajilin editor</h1>
          <p className="subhead">
            Sketch clues, walls, and loop segments with a fast grid-first UI.
          </p>
        </div>
        <div className="grid-controls">
          <label>
            Rows
            <input
              type="number"
              min={3}
              max={25}
              value={draftRows}
              onChange={(event) => setDraftRows(Number(event.target.value))}
            />
          </label>
          <label>
            Columns
            <input
              type="number"
              min={3}
              max={25}
              value={draftCols}
              onChange={(event) => setDraftCols(Number(event.target.value))}
            />
          </label>
          <button type="button" onClick={applyResize}>
            Resize grid
          </button>
        </div>
      </header>

      <main className="workspace">
        <section className="panel">
          <h2>Cell editor</h2>
          <p className="panel-note">
            Tap cells to cycle empty → wall → path. Drag edges to draw or erase
            loop segments.
          </p>
          <div className="panel-block">
            <div className="selection-card">
              <div>
                <p className="label">Selected cell</p>
                <strong>
                  {selected
                    ? `r${selected.row + 1} c${selected.col + 1}`
                    : 'none'}
                </strong>
              </div>
              <span className="pill">
                {selectedCell?.kind ?? 'empty'}
              </span>
            </div>
          </div>

          <div className="panel-block">
            <p className="label">Clue settings</p>
            <div className="clue-controls">
              <label>
                Direction
                <select
                  value={clueDir}
                  onChange={(event) =>
                    setClueDir(event.target.value as Direction)
                  }
                >
                  <option value="up">Up</option>
                  <option value="right">Right</option>
                  <option value="down">Down</option>
                  <option value="left">Left</option>
                </select>
              </label>
              <label>
                Count
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={clueCount}
                  onChange={(event) => setClueCount(Number(event.target.value))}
                />
              </label>
              <div className="clue-actions">
                <button
                  type="button"
                  onClick={() => {
                    if (!selected) return
                    const index = cellIndex(selected.row, selected.col, cols)
                    const target = cells[index]
                    const incident = incidentEdgeIndexes(
                      selected.row,
                      selected.col,
                      rows,
                      cols
                    )
                    if (target.kind !== 'empty') {
                      setRuleMessage('Clues can only be placed on empty cells.')
                      return
                    }
                    if (incident.some((edgeIndex) => edges[edgeIndex])) {
                      setRuleMessage('Remove loop edges before placing a clue.')
                      return
                    }
                    updateCell(selected.row, selected.col, {
                      kind: 'clue',
                      dir: clueDir,
                      count: clueCount,
                    })
                    setRuleMessage(null)
                  }}
                  disabled={!selected}
                >
                  Set clue
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    if (!selected) return
                    updateCell(selected.row, selected.col, { kind: 'empty' })
                    setRuleMessage(null)
                  }}
                  disabled={!selected}
                >
                  Clear
                </button>
              </div>
            </div>
          </div>

          <div className="panel-block">
            <p className="label">Rule checks</p>
            <div className="rule-summary">
              <p className={ruleIssues.length === 0 ? 'ok' : 'warn'}>
                {ruleIssues.length === 0
                  ? 'All Yajilin rules satisfied.'
                  : `${ruleIssues.length} issue(s) detected.`}
              </p>
              {ruleMessage && <p className="rule-message">{ruleMessage}</p>}
              {ruleIssues.length > 0 && (
                <ul>
                  {ruleIssues.slice(0, 6).map((issue, index) => (
                    <li key={`issue-${index}`}>{issue}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="panel-block">
            <p className="label">Generator</p>
            <div className="generator-controls">
              <label>
                Loop coverage
                <input
                  type="number"
                  step={0.05}
                  min={0.25}
                  max={0.85}
                  value={loopCoverage}
                  onChange={(event) =>
                    setLoopCoverage(Number(event.target.value))
                  }
                />
              </label>
              <label>
                Wall density
                <input
                  type="number"
                  step={0.05}
                  min={0}
                  max={0.6}
                  value={wallDensity}
                  onChange={(event) =>
                    setWallDensity(Number(event.target.value))
                  }
                />
              </label>
              <label>
                Clue density
                <input
                  type="number"
                  step={0.05}
                  min={0}
                  max={0.6}
                  value={clueDensity}
                  onChange={(event) =>
                    setClueDensity(Number(event.target.value))
                  }
                />
              </label>
              <button type="button" onClick={handleGenerate}>
                Generate puzzle
              </button>
              <p className="panel-note">
                This draft generator focuses on a single loop, random walls, and
                auto-counted clues.
              </p>
            </div>
          </div>

          <div className="panel-block">
            <p className="label">JSON import/export</p>
            <div className="io-controls">
              <textarea
                value={ioValue}
                placeholder="Paste puzzle JSON or export the current grid."
                onChange={(event) => setIoValue(event.target.value)}
              />
              <div className="io-actions">
                <button type="button" onClick={exportPuzzle}>
                  Export
                </button>
                <button type="button" className="ghost" onClick={importPuzzle}>
                  Import
                </button>
              </div>
              {ioMessage && <p className="io-message">{ioMessage}</p>}
            </div>
          </div>
        </section>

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
                const isSelected =
                  selected?.row === row && selected?.col === col
                return (
                  <button
                    key={`cell-${row}-${col}`}
                    type="button"
                    className={`cell ${cell.kind} ${
                      isSelected ? 'selected' : ''
                    }`}
                    style={{
                      gridRow: row * 2 + 1,
                      gridColumn: col * 2 + 1,
                    }}
                    onClick={() => handleCellClick(row, col)}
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
                      handleEdgePointerDown(index)
                    }}
                    onPointerEnter={() => handleEdgePointerEnter(index)}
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
                      handleEdgePointerDown(index)
                    }}
                    onPointerEnter={() => handleEdgePointerEnter(index)}
                  />
                )
              })
            )}
          </div>
        </section>
      </main>
    </div>
  )
}

export default App
