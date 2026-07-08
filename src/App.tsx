import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  createProjectStorage,
  usePersistentState,
} from '@taylorvance/tv-shared-web'
import { FaRandom, FaRedo, FaUndo } from 'react-icons/fa'
import './App.css'
import Grid, { type ClueStatus } from './components/Grid'
import {
  cellIndex,
  createEdges,
  edgeIndexBetween,
  incidentEdgeIndexes,
} from './logic/grid'
import { generatePlayPuzzle } from './logic/generator'
import {
  createPuzzleCells,
  starterPuzzles,
  type PlayPuzzle,
} from './logic/puzzles'
import { validatePuzzle } from './logic/validation'
import { type Cell, type Point } from './logic/types'

type AssistSettings = {
  clueFeedback: boolean
}

type BoardSnapshot = {
  cells: Cell[]
  edges: boolean[]
}

type HistoryState = {
  past: BoardSnapshot[]
  future: BoardSnapshot[]
  activeActionKey: string | null
}

const areAdjacent = (a: Point | null, b: Point) =>
  !!a && Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1

const cycleCell = (cell: Cell): Cell => {
  if (cell.kind === 'empty') return { kind: 'path' }
  if (cell.kind === 'path') return { kind: 'wall' }
  if (cell.kind === 'wall') return { kind: 'empty' }
  return cell
}

type DragMode = 'draw' | 'erase'

const appStorage = createProjectStorage('yajilin', { version: 1 })

const DEFAULT_ASSIST_SETTINGS: AssistSettings = {
  clueFeedback: false,
}

function App() {
  const [puzzles, setPuzzles] = useState<PlayPuzzle[]>(starterPuzzles)
  const [puzzle, setPuzzle] = useState<PlayPuzzle>(starterPuzzles[0])
  const [cells, setCells] = useState<Cell[]>(() => createPuzzleCells(puzzle))
  const [edges, setEdges] = useState<boolean[]>(() =>
    createEdges(puzzle.rows, puzzle.cols)
  )
  const [activeCell, setActiveCell] = useState<Point | null>(null)
  const [history, setHistory] = useState<HistoryState>({
    past: [],
    future: [],
    activeActionKey: null,
  })
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [assistSettings, setAssistSettings] = usePersistentState(
    appStorage,
    'assist-settings',
    {
      defaultValue: DEFAULT_ASSIST_SETTINGS,
    },
  )

  const cellsRef = useRef(cells)
  const edgesRef = useRef(edges)
  const draggingRef = useRef(false)
  const dragModeRef = useRef<DragMode | null>(null)
  const dragCellRef = useRef<Point | null>(null)
  const dragStartSnapshotRef = useRef<BoardSnapshot | null>(null)
  const suppressClickRef = useRef(false)

  const syncState = useCallback((nextCells: Cell[], nextEdges: boolean[]) => {
    cellsRef.current = nextCells
    edgesRef.current = nextEdges
    setCells(nextCells)
    setEdges(nextEdges)
  }, [])

  const resetInteraction = useCallback(() => {
    dragCellRef.current = null
    dragModeRef.current = null
    dragStartSnapshotRef.current = null
    draggingRef.current = false
    suppressClickRef.current = false
    setActiveCell(null)
  }, [])

  const commitState = useCallback((
    nextCells: Cell[],
    nextEdges: boolean[],
    options: {
      actionKey?: string
      historySnapshot?: BoardSnapshot
    } = {},
  ) => {
    const historySnapshot = options.historySnapshot ?? {
      cells: cellsRef.current,
      edges: edgesRef.current,
    }
    setHistory((currentHistory) => ({
      past:
        options.actionKey &&
        currentHistory.activeActionKey === options.actionKey &&
        currentHistory.past.length > 0
          ? currentHistory.past
          : [...currentHistory.past, historySnapshot],
      future: [],
      activeActionKey: options.actionKey ?? null,
    }))
    syncState(nextCells, nextEdges)
  }, [syncState])

  const restoreSnapshot = useCallback((snapshot: BoardSnapshot) => {
    resetInteraction()
    syncState(snapshot.cells, snapshot.edges)
  }, [resetInteraction, syncState])

  const resetPuzzle = (targetPuzzle = puzzle) => {
    const nextCells = createPuzzleCells(targetPuzzle)
    const nextEdges = createEdges(targetPuzzle.rows, targetPuzzle.cols)
    resetInteraction()
    setHistory({ past: [], future: [], activeActionKey: null })
    syncState(nextCells, nextEdges)
  }

  const loadPuzzle = (nextPuzzleId: string) => {
    const nextPuzzle =
      puzzles.find((candidate) => candidate.id === nextPuzzleId) ??
      puzzles[0] ??
      starterPuzzles[0]
    setPuzzle(nextPuzzle)
    resetPuzzle(nextPuzzle)
  }

  const generateNextPuzzle = () => {
    const generatedCount =
      puzzles.filter((candidate) => candidate.id.startsWith('generated-'))
        .length + 1
    const nextPuzzle = {
      ...generatePlayPuzzle({
        rows: 5,
        cols: 5,
        seed: `ui-${Date.now()}`,
      }),
      title: `Generated ${generatedCount}`,
    }

    setPuzzles((currentPuzzles) => [...currentPuzzles, nextPuzzle])
    setPuzzle(nextPuzzle)
    resetPuzzle(nextPuzzle)
  }

  const handleUndo = useCallback(() => {
    const previousSnapshot = history.past.at(-1)
    if (!previousSnapshot) return

    setHistory({
      past: history.past.slice(0, -1),
      future: [
        {
          cells: cellsRef.current,
          edges: edgesRef.current,
        },
        ...history.future,
      ],
      activeActionKey: null,
    })
    restoreSnapshot(previousSnapshot)
  }, [history, restoreSnapshot])

  const handleRedo = useCallback(() => {
    const nextSnapshot = history.future[0]
    if (!nextSnapshot) return

    setHistory({
      past: [
        ...history.past,
        {
          cells: cellsRef.current,
          edges: edgesRef.current,
        },
      ],
      future: history.future.slice(1),
      activeActionKey: null,
    })
    restoreSnapshot(nextSnapshot)
  }, [history, restoreSnapshot])

  useEffect(() => {
    cellsRef.current = cells
  }, [cells])

  useEffect(() => {
    edgesRef.current = edges
  }, [edges])

  useEffect(() => {
    const stopDragging = () => {
      draggingRef.current = false
      dragCellRef.current = null
      dragModeRef.current = null
      dragStartSnapshotRef.current = null
    }
    window.addEventListener('pointerup', stopDragging)
    window.addEventListener('pointercancel', stopDragging)
    return () => {
      window.removeEventListener('pointerup', stopDragging)
      window.removeEventListener('pointercancel', stopDragging)
    }
  }, [])

  useEffect(() => {
    if (!isSettingsOpen) {
      return undefined
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSettingsOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isSettingsOpen])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isUndo =
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'z'
      const isRedo =
        (event.metaKey || event.ctrlKey) &&
        (event.key.toLowerCase() === 'y' ||
          (event.shiftKey && event.key.toLowerCase() === 'z'))

      if (isUndo) {
        event.preventDefault()
        handleUndo()
      }

      if (isRedo) {
        event.preventDefault()
        handleRedo()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [handleRedo, handleUndo])

  const completionIssues = useMemo(
    () =>
      validatePuzzle(cells, edges, puzzle.rows, puzzle.cols, {
        requireComplete: true,
      }),
    [cells, edges, puzzle.rows, puzzle.cols]
  )

  const isSolved = completionIssues.length === 0
  const clueStatuses = useMemo<(ClueStatus | null)[]>(() => {
    if (!assistSettings.clueFeedback) return []

    return cells.map((cell, index) => {
      if (cell.kind !== 'clue') return null
      let row = Math.floor(index / puzzle.cols)
      let col = index % puzzle.cols
      let wallCount = 0

      while (true) {
        if (cell.dir === 'up') row -= 1
        if (cell.dir === 'right') col += 1
        if (cell.dir === 'down') row += 1
        if (cell.dir === 'left') col -= 1
        if (
          row < 0 ||
          row >= puzzle.rows ||
          col < 0 ||
          col >= puzzle.cols
        ) {
          break
        }
        if (cells[cellIndex(row, col, puzzle.cols)].kind === 'wall') {
          wallCount += 1
        }
      }

      if (wallCount > cell.count) return 'overfilled'
      if (wallCount === cell.count) return 'satisfied'
      return null
    })
  }, [assistSettings.clueFeedback, cells, puzzle.cols, puzzle.rows])
  const canUndo = history.past.length > 0
  const canRedo = history.future.length > 0

  const clearIncidentEdges = (
    row: number,
    col: number,
    nextEdges: boolean[]
  ) => {
    incidentEdgeIndexes(row, col, puzzle.rows, puzzle.cols).forEach(
      (edgeIndex) => {
        nextEdges[edgeIndex] = false
      }
    )
  }

  const degreeForCell = (row: number, col: number, nextEdges: boolean[]) =>
    incidentEdgeIndexes(row, col, puzzle.rows, puzzle.cols).reduce(
      (count, edgeIndex) => count + (nextEdges[edgeIndex] ? 1 : 0),
      0
    )

  const clearIfIsolatedPath = (
    point: Point,
    nextCells: Cell[],
    nextEdges: boolean[]
  ) => {
    const index = cellIndex(point.row, point.col, puzzle.cols)
    if (nextCells[index].kind !== 'path') return
    if (degreeForCell(point.row, point.col, nextEdges) === 0) {
      nextCells[index] = { kind: 'empty' }
    }
  }

  const connectIfPossible = (
    from: Point | null,
    to: Point,
    nextCells: Cell[],
    nextEdges: boolean[]
  ) => {
    if (!from || !areAdjacent(from, to)) return false
    const fromCell = nextCells[cellIndex(from.row, from.col, puzzle.cols)]
    const toCell = nextCells[cellIndex(to.row, to.col, puzzle.cols)]
    if (fromCell.kind === 'clue' || fromCell.kind === 'wall') return false
    if (toCell.kind === 'clue' || toCell.kind === 'wall') return false
    const edgeIndex = edgeIndexBetween(from, to, puzzle.rows, puzzle.cols)
    if (nextEdges[edgeIndex]) return true
    if (
      degreeForCell(from.row, from.col, nextEdges) >= 2 ||
      degreeForCell(to.row, to.col, nextEdges) >= 2
    ) {
      return false
    }
    nextCells[cellIndex(from.row, from.col, puzzle.cols)] = { kind: 'path' }
    nextCells[cellIndex(to.row, to.col, puzzle.cols)] = { kind: 'path' }
    nextEdges[edgeIndex] = true
    return true
  }

  const eraseIfPossible = (
    from: Point | null,
    to: Point,
    nextCells: Cell[],
    nextEdges: boolean[]
  ) => {
    if (!from || !areAdjacent(from, to)) return false
    const edgeIndex = edgeIndexBetween(from, to, puzzle.rows, puzzle.cols)
    if (!nextEdges[edgeIndex]) return false
    nextEdges[edgeIndex] = false
    clearIfIsolatedPath(from, nextCells, nextEdges)
    clearIfIsolatedPath(to, nextCells, nextEdges)
    return true
  }

  const dragPathTo = (to: Point) => {
    const current = cellsRef.current[cellIndex(to.row, to.col, puzzle.cols)]
    const from = dragCellRef.current
    if (!from || !areAdjacent(from, to)) return

    const edgeIndex = edgeIndexBetween(from, to, puzzle.rows, puzzle.cols)
    if (!dragModeRef.current) {
      dragModeRef.current = edgesRef.current[edgeIndex] ? 'erase' : 'draw'
    }

    const nextCells = cellsRef.current.slice()
    const nextEdges = edgesRef.current.slice()
    const changed =
      dragModeRef.current === 'erase'
        ? eraseIfPossible(from, to, nextCells, nextEdges)
        : current.kind !== 'clue' &&
          current.kind !== 'wall' &&
          connectIfPossible(from, to, nextCells, nextEdges)

    if (changed) {
      if (!dragStartSnapshotRef.current) {
        dragStartSnapshotRef.current = {
          cells: cellsRef.current,
          edges: edgesRef.current,
        }
        commitState(nextCells, nextEdges, {
          historySnapshot: dragStartSnapshotRef.current,
        })
      } else {
        syncState(nextCells, nextEdges)
      }
      dragCellRef.current = to
      setActiveCell(to)
    }
  }

  const handleCellClick = (row: number, col: number) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }

    const point = { row, col }
    const index = cellIndex(row, col, puzzle.cols)
    const current = cellsRef.current[index]
    if (current.kind === 'clue') return

    const nextCells = cellsRef.current.slice()
    const nextEdges = edgesRef.current.slice()

    const nextCell = cycleCell(current)
    nextCells[index] = nextCell

    if (current.kind === 'path') {
      clearIncidentEdges(row, col, nextEdges)
    }

    setActiveCell(point)

    commitState(nextCells, nextEdges, {
      actionKey: `cycle:${row}:${col}`,
    })
  }

  const handleCellPointerDown = (row: number, col: number, button: number) => {
    if (button !== 0) return
    const cell = cellsRef.current[cellIndex(row, col, puzzle.cols)]
    if (cell.kind === 'clue' || cell.kind === 'wall') return
    draggingRef.current = true
    dragModeRef.current = null
    dragCellRef.current = { row, col }
    dragStartSnapshotRef.current = null
    suppressClickRef.current = false
  }

  const handleCellPointerEnter = (row: number, col: number) => {
    if (!draggingRef.current) return
    const next = { row, col }
    if (!areAdjacent(dragCellRef.current, next)) return
    suppressClickRef.current = true
    dragPathTo(next)
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <h1>Yajilin</h1>
        <div className="toolbar">
          <select
            aria-label="Puzzle"
            value={puzzle.id}
            onChange={(event) => loadPuzzle(event.target.value)}
          >
            {puzzles.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="Generate puzzle"
            title="Generate puzzle"
            className="secondary"
            onClick={generateNextPuzzle}
          >
            <FaRandom className="toolbar-icon" />
          </button>
          <button
            type="button"
            aria-label="Undo"
            className="secondary"
            disabled={!canUndo}
            onClick={handleUndo}
          >
            <FaUndo className="toolbar-icon" />
          </button>
          <button
            type="button"
            aria-label="Redo"
            className="secondary"
            disabled={!canRedo}
            onClick={handleRedo}
          >
            <FaRedo className="toolbar-icon" />
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => resetPuzzle()}
          >
            Reset
          </button>
          <button
            type="button"
            aria-expanded={isSettingsOpen}
            aria-label="Settings"
            className={
              isSettingsOpen
                ? 'settings-button settings-button-active'
                : 'settings-button'
            }
            onClick={() => setIsSettingsOpen((isOpen) => !isOpen)}
          >
            <svg
              aria-hidden="true"
              className="settings-icon"
              viewBox="0 0 24 24"
            >
              <path d="M4 7h16" />
              <path d="M4 12h16" />
              <path d="M4 17h16" />
              <circle cx="9" cy="7" r="2.2" />
              <circle cx="15" cy="12" r="2.2" />
              <circle cx="11" cy="17" r="2.2" />
            </svg>
          </button>
        </div>
        {isSettingsOpen && (
          <section className="settings-panel" aria-label="Settings">
            <label className="assist-toggle">
              <span>
                <strong>Clue feedback</strong>
                <span>Dim satisfied clues and flag overfilled clues.</span>
              </span>
              <input
                type="checkbox"
                checked={assistSettings.clueFeedback}
                onChange={(event) =>
                  setAssistSettings((currentSettings) => ({
                    ...currentSettings,
                    clueFeedback: event.target.checked,
                  }))
                }
              />
            </label>
          </section>
        )}
      </header>

      <main className="play-layout">
        <Grid
          rows={puzzle.rows}
          cols={puzzle.cols}
          cells={cells}
          edges={edges}
          activeCell={activeCell}
          clueStatuses={clueStatuses}
          isSolved={isSolved}
          onCellClick={handleCellClick}
          onCellPointerDown={handleCellPointerDown}
          onCellPointerEnter={handleCellPointerEnter}
        />
      </main>
    </div>
  )
}

export default App
