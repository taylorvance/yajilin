import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BrandBadge,
  SourceBadge,
  createProjectStorage,
  useHotkeys,
  usePersistentState,
  useThemePreference,
  useUrlState,
  type ThemePreference,
  type ValueCodec,
} from '@taylorvance/tv-shared-web'
import {
  FaAdjust,
  FaMoon,
  FaRandom,
  FaRedo,
  FaSun,
  FaUndo,
} from 'react-icons/fa'
import './App.css'
import Grid from './components/Grid'
import {
  cellIndex,
  createEdges,
  edgeIndexBetween,
  incidentEdgeIndexes,
} from './logic/grid'
import {
  type GeneratorWorkerRequest,
  type GeneratorWorkerResponse,
  type GeneratorWorkerSuccess,
} from './logic/generatorWorkerProtocol'
import { decodePlayPuzzle, encodePlayPuzzle } from './logic/puzzleUrl'
import {
  createPuzzleCells,
  starterPuzzles,
  type PlayPuzzle,
} from './logic/puzzles'
import {
  getAdjacentWallIndexes,
  getClueStatus,
  validatePuzzle,
  type ClueStatus,
} from './logic/validation'
import { type Cell, type Point } from './logic/types'

type AssistSettings = {
  ruleFeedback: boolean
  clueFeedback?: boolean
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
type GenerationStatus = 'idle' | 'generating' | 'slow' | 'error'
type ActiveGenerationRequest = {
  id: number
  intent: 'background' | 'user'
  timeoutId: number
}

const appStorage = createProjectStorage('yajilin', { version: 1 })

const DEFAULT_ASSIST_SETTINGS: AssistSettings = {
  ruleFeedback: false,
}

const THEME_CYCLE: ThemePreference[] = ['system', 'light', 'dark']
const GENERATED_PUZZLE_ROWS = 7
const GENERATED_PUZZLE_COLS = 7
const INTERACTIVE_GENERATOR_OPTIONS = {
  maxAttempts: 90,
  maxSolverNodes: 25_000,
  curationCandidates: 3,
  clueVariantsPerLayout: 2,
}
const BACKGROUND_GENERATOR_QUEUE_SIZE = 1
const SLOW_GENERATION_MS = 8_000

const puzzleUrlCodec: ValueCodec<string> = {
  parse: (encoded) => {
    decodePlayPuzzle(encoded)
    return encoded
  },
  serialize: (encoded) => encoded,
}

const starterPuzzlesByEncoding = new Map(
  starterPuzzles.map((puzzle) => [encodePlayPuzzle(puzzle), puzzle]),
)

const resolveUrlPuzzle = (encoded: string) =>
  encoded
    ? (starterPuzzlesByEncoding.get(encoded) ?? decodePlayPuzzle(encoded))
    : starterPuzzles[0]

const getNextThemePreference = (
  currentPreference: ThemePreference,
): ThemePreference => {
  const currentIndex = THEME_CYCLE.indexOf(currentPreference)
  return THEME_CYCLE[(currentIndex + 1) % THEME_CYCLE.length]
}

const getThemeLabel = (preference: ThemePreference) => {
  if (preference === 'system') return 'Auto'
  if (preference === 'light') return 'Light'
  return 'Dark'
}

function App() {
  const [encodedPuzzle, setEncodedPuzzle] = useUrlState('p', {
    codec: puzzleUrlCodec,
    defaultValue: '',
    history: 'push',
  })
  const urlPuzzle = useMemo(
    () => resolveUrlPuzzle(encodedPuzzle),
    [encodedPuzzle],
  )
  const [puzzles, setPuzzles] = useState<PlayPuzzle[]>(() =>
    starterPuzzles.some((candidate) => candidate.id === urlPuzzle.id)
      ? starterPuzzles
      : [...starterPuzzles, urlPuzzle],
  )
  const [puzzle, setPuzzle] = useState<PlayPuzzle>(urlPuzzle)
  const [cells, setCells] = useState<Cell[]>(() => createPuzzleCells(puzzle))
  const [edges, setEdges] = useState<boolean[]>(() =>
    createEdges(puzzle.rows, puzzle.cols),
  )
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
  const { resolvedTheme, setThemePreference, themePreference } =
    useThemePreference(appStorage, { applyToDocument: true })

  const cellsRef = useRef(cells)
  const edgesRef = useRef(edges)
  const puzzlesRef = useRef(puzzles)
  const generatorWorkerRef = useRef<Worker | null>(null)
  const generatorRequestIdRef = useRef(0)
  const activeGenerationRef = useRef<ActiveGenerationRequest | null>(null)
  const generatedPuzzleQueueRef = useRef<GeneratorWorkerSuccess[]>([])
  const isBackgroundGenerationSuspendedRef = useRef(false)
  const draggingRef = useRef(false)
  const activePointerIdRef = useRef<number | null>(null)
  const dragModeRef = useRef<DragMode | null>(null)
  const dragCellRef = useRef<Point | null>(null)
  const dragStartSnapshotRef = useRef<BoardSnapshot | null>(null)
  const suppressClickRef = useRef(false)
  const settingsButtonRef = useRef<HTMLButtonElement>(null)
  const settingsPanelRef = useRef<HTMLElement>(null)
  const [isGeneratingPuzzle, setIsGeneratingPuzzle] = useState(false)
  const [generationStatus, setGenerationStatus] =
    useState<GenerationStatus>('idle')
  const [generationError, setGenerationError] = useState<string | null>(null)
  const [queuedGeneratedPuzzleCount, setQueuedGeneratedPuzzleCount] =
    useState(0)

  useEffect(() => {
    puzzlesRef.current = puzzles
  }, [puzzles])

  useEffect(
    () => () => {
      const activeGeneration = activeGenerationRef.current
      if (activeGeneration) window.clearTimeout(activeGeneration.timeoutId)
      generatorWorkerRef.current?.terminate()
    },
    [],
  )

  const getGeneratorWorker = useCallback(() => {
    generatorWorkerRef.current ??= new Worker(
      new URL('./logic/generator.worker.ts', import.meta.url),
      { type: 'module' },
    )
    return generatorWorkerRef.current
  }, [])

  const syncState = useCallback((nextCells: Cell[], nextEdges: boolean[]) => {
    cellsRef.current = nextCells
    edgesRef.current = nextEdges
    setCells(nextCells)
    setEdges(nextEdges)
  }, [])

  const resetInteraction = useCallback(() => {
    activePointerIdRef.current = null
    dragCellRef.current = null
    dragModeRef.current = null
    dragStartSnapshotRef.current = null
    draggingRef.current = false
    suppressClickRef.current = false
  }, [])

  const commitState = useCallback(
    (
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
    },
    [syncState],
  )

  const restoreSnapshot = useCallback(
    (snapshot: BoardSnapshot) => {
      resetInteraction()
      syncState(snapshot.cells, snapshot.edges)
    },
    [resetInteraction, syncState],
  )

  const resetPuzzle = useCallback(
    (targetPuzzle: PlayPuzzle) => {
      const nextCells = createPuzzleCells(targetPuzzle)
      const nextEdges = createEdges(targetPuzzle.rows, targetPuzzle.cols)
      resetInteraction()
      setHistory({ past: [], future: [], activeActionKey: null })
      syncState(nextCells, nextEdges)
    },
    [resetInteraction, syncState],
  )

  const loadPuzzle = (nextPuzzleId: string) => {
    const nextPuzzle =
      puzzles.find((candidate) => candidate.id === nextPuzzleId) ??
      puzzles[0] ??
      starterPuzzles[0]
    setPuzzle(nextPuzzle)
    resetPuzzle(nextPuzzle)
    setEncodedPuzzle(encodePlayPuzzle(nextPuzzle))
  }

  const consumeGeneratedPuzzle = useCallback(
    (generatedPuzzle: GeneratorWorkerSuccess) => {
      const currentPuzzles = puzzlesRef.current
      const existingPuzzle = currentPuzzles.find(
        (candidate) => encodePlayPuzzle(candidate) === generatedPuzzle.encoded,
      )
      const generatedCount =
        currentPuzzles.filter((candidate) =>
          candidate.id.startsWith('generated-'),
        ).length + 1
      const nextPuzzle =
        existingPuzzle ??
        ({
          ...decodePlayPuzzle(generatedPuzzle.encoded),
          id: `generated-${String(generatedPuzzle.metrics.seed)}-${generatedCount}`,
          title: `Generated ${generatedCount}`,
          difficulty: generatedPuzzle.difficulty,
        } satisfies PlayPuzzle)

      setPuzzles((current) =>
        current.some(
          (candidate) =>
            encodePlayPuzzle(candidate) === generatedPuzzle.encoded,
        )
          ? current
          : [...current, nextPuzzle],
      )
      setPuzzle(nextPuzzle)
      resetPuzzle(nextPuzzle)
      setEncodedPuzzle(generatedPuzzle.encoded)
    },
    [resetPuzzle, setEncodedPuzzle],
  )

  const clearActiveGeneration = useCallback(() => {
    const activeGeneration = activeGenerationRef.current
    if (activeGeneration) window.clearTimeout(activeGeneration.timeoutId)
    activeGenerationRef.current = null
  }, [])

  const failGeneration = useCallback(
    (message: string, intent: ActiveGenerationRequest['intent']) => {
      clearActiveGeneration()
      if (intent === 'background') return

      setIsGeneratingPuzzle(false)
      setGenerationStatus('error')
      setGenerationError(message)
    },
    [clearActiveGeneration],
  )

  const startGenerationRequest = useCallback(
    (intent: ActiveGenerationRequest['intent']) => {
      if (activeGenerationRef.current) return false

      isBackgroundGenerationSuspendedRef.current = false
      const requestId = generatorRequestIdRef.current + 1
      generatorRequestIdRef.current = requestId
      if (intent === 'user') {
        setIsGeneratingPuzzle(true)
        setGenerationStatus('generating')
        setGenerationError(null)
      }

      const timeoutId = window.setTimeout(() => {
        const activeGeneration = activeGenerationRef.current
        if (activeGeneration?.id !== requestId) return
        if (activeGeneration.intent !== 'user') return
        setGenerationStatus('slow')
      }, SLOW_GENERATION_MS)

      activeGenerationRef.current = {
        id: requestId,
        intent,
        timeoutId,
      }

      const worker = getGeneratorWorker()
      let cleanup = () => undefined

      const completeRequest = () => {
        cleanup()
        clearActiveGeneration()
      }

      const handleMessage = (
        event: MessageEvent<GeneratorWorkerResponse>,
      ): void => {
        const response = event.data
        if (response.id !== requestId) return

        const activeGeneration = activeGenerationRef.current
        const responseIntent = activeGeneration?.intent ?? intent

        if (response.type === 'failed') {
          completeRequest()
          failGeneration(response.message, responseIntent)
          return
        }

        completeRequest()
        if (responseIntent === 'background') {
          generatedPuzzleQueueRef.current = [
            ...generatedPuzzleQueueRef.current,
            response,
          ].slice(-BACKGROUND_GENERATOR_QUEUE_SIZE)
          setQueuedGeneratedPuzzleCount(generatedPuzzleQueueRef.current.length)
          return
        }

        setIsGeneratingPuzzle(false)
        setGenerationStatus('idle')
        setGenerationError(null)
        consumeGeneratedPuzzle(response)
      }

      const handleError = (event: ErrorEvent) => {
        const activeGeneration = activeGenerationRef.current
        const responseIntent = activeGeneration?.intent ?? intent
        generatorWorkerRef.current?.terminate()
        generatorWorkerRef.current = null
        completeRequest()
        failGeneration(
          event.message || 'Puzzle generation failed.',
          responseIntent,
        )
      }

      const handleMessageError = () => {
        const activeGeneration = activeGenerationRef.current
        const responseIntent = activeGeneration?.intent ?? intent
        completeRequest()
        failGeneration(
          'Puzzle generation returned an unreadable response.',
          responseIntent,
        )
      }

      cleanup = () => {
        worker.removeEventListener('message', handleMessage)
        worker.removeEventListener('error', handleError)
        worker.removeEventListener('messageerror', handleMessageError)
      }

      worker.addEventListener('message', handleMessage)
      worker.addEventListener('error', handleError)
      worker.addEventListener('messageerror', handleMessageError)

      const request: GeneratorWorkerRequest = {
        id: requestId,
        type: 'generate',
        options: {
          rows: GENERATED_PUZZLE_ROWS,
          cols: GENERATED_PUZZLE_COLS,
          seed: `ui-${Date.now()}-${requestId}`,
          ...INTERACTIVE_GENERATOR_OPTIONS,
        },
      }
      worker.postMessage(request)
      return true
    },
    [
      clearActiveGeneration,
      consumeGeneratedPuzzle,
      failGeneration,
      getGeneratorWorker,
    ],
  )

  const requestBackgroundPuzzle = useCallback(() => {
    if (isBackgroundGenerationSuspendedRef.current) return
    if (
      generatedPuzzleQueueRef.current.length >= BACKGROUND_GENERATOR_QUEUE_SIZE
    ) {
      return
    }
    startGenerationRequest('background')
  }, [startGenerationRequest])

  const cancelGeneration = useCallback(() => {
    if (!activeGenerationRef.current) return
    isBackgroundGenerationSuspendedRef.current = true
    generatorWorkerRef.current?.terminate()
    generatorWorkerRef.current = null
    clearActiveGeneration()
    setIsGeneratingPuzzle(false)
    setGenerationStatus('idle')
    setGenerationError(null)
  }, [clearActiveGeneration])

  const generateNextPuzzle = () => {
    isBackgroundGenerationSuspendedRef.current = false

    const queuedPuzzle = generatedPuzzleQueueRef.current.shift()
    if (queuedPuzzle) {
      setQueuedGeneratedPuzzleCount(generatedPuzzleQueueRef.current.length)
      setIsGeneratingPuzzle(false)
      setGenerationStatus('idle')
      setGenerationError(null)
      consumeGeneratedPuzzle(queuedPuzzle)
      requestBackgroundPuzzle()
      return
    }

    const activeGeneration = activeGenerationRef.current
    if (activeGeneration) {
      if (activeGeneration.intent === 'background') {
        activeGeneration.intent = 'user'
        window.clearTimeout(activeGeneration.timeoutId)
        activeGeneration.timeoutId = window.setTimeout(() => {
          const currentGeneration = activeGenerationRef.current
          if (currentGeneration?.id !== activeGeneration.id) return
          if (currentGeneration.intent !== 'user') return
          setGenerationStatus('slow')
        }, SLOW_GENERATION_MS)
        setIsGeneratingPuzzle(true)
        setGenerationStatus('generating')
        setGenerationError(null)
      }
      return
    }

    startGenerationRequest('user')
  }

  useEffect(() => {
    requestBackgroundPuzzle()
  }, [queuedGeneratedPuzzleCount, requestBackgroundPuzzle])

  useEffect(() => {
    if (encodePlayPuzzle(puzzle) === encodePlayPuzzle(urlPuzzle)) return

    setPuzzles((currentPuzzles) =>
      currentPuzzles.some(
        (candidate) =>
          encodePlayPuzzle(candidate) === encodePlayPuzzle(urlPuzzle),
      )
        ? currentPuzzles
        : [...currentPuzzles, urlPuzzle],
    )
    setPuzzle(urlPuzzle)
    resetPuzzle(urlPuzzle)
  }, [puzzle, resetPuzzle, urlPuzzle])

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

  useHotkeys(
    [
      { keys: 'mod+z', callback: handleUndo },
      { keys: 'mod+shift+z, mod+y', callback: handleRedo },
    ],
    { preventDefault: true },
    [handleRedo, handleUndo],
  )

  useEffect(() => {
    cellsRef.current = cells
  }, [cells])

  useEffect(() => {
    edgesRef.current = edges
  }, [edges])

  useEffect(() => {
    const clearDrag = () => {
      activePointerIdRef.current = null
      draggingRef.current = false
      dragCellRef.current = null
      dragModeRef.current = null
      dragStartSnapshotRef.current = null
    }
    const stopDragging = (event: PointerEvent) => {
      if (activePointerIdRef.current !== event.pointerId) return
      const dragStartSnapshot = dragStartSnapshotRef.current
      if (dragStartSnapshot) {
        commitState(cellsRef.current, edgesRef.current, {
          historySnapshot: dragStartSnapshot,
        })
      }
      clearDrag()
    }
    const cancelDragging = (event: PointerEvent) => {
      if (activePointerIdRef.current !== event.pointerId) return
      const dragStartSnapshot = dragStartSnapshotRef.current
      if (dragStartSnapshot) {
        syncState(dragStartSnapshot.cells, dragStartSnapshot.edges)
      }
      suppressClickRef.current = false
      clearDrag()
    }
    window.addEventListener('pointerup', stopDragging)
    window.addEventListener('pointercancel', cancelDragging)
    return () => {
      window.removeEventListener('pointerup', stopDragging)
      window.removeEventListener('pointercancel', cancelDragging)
    }
  }, [commitState, syncState])

  useEffect(() => {
    if (!isSettingsOpen) {
      return undefined
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSettingsOpen(false)
      }
    }
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (
        settingsButtonRef.current?.contains(target) ||
        settingsPanelRef.current?.contains(target)
      ) {
        return
      }
      setIsSettingsOpen(false)
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('pointerdown', handlePointerDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [isSettingsOpen])

  const completionIssues = useMemo(
    () =>
      validatePuzzle(cells, edges, puzzle.rows, puzzle.cols, {
        requireComplete: true,
      }),
    [cells, edges, puzzle.rows, puzzle.cols],
  )

  const isSolved = completionIssues.length === 0
  const ruleFeedbackEnabled =
    assistSettings.ruleFeedback ?? assistSettings.clueFeedback ?? false
  const clueStatuses = useMemo<(ClueStatus | null)[]>(() => {
    if (!ruleFeedbackEnabled) return []

    return cells.map((cell, index) =>
      cell.kind === 'clue'
        ? getClueStatus(cells, puzzle.rows, puzzle.cols, {
            row: Math.floor(index / puzzle.cols),
            col: index % puzzle.cols,
          })
        : null,
    )
  }, [cells, puzzle.cols, puzzle.rows, ruleFeedbackEnabled])
  const incorrectWallIndexes = useMemo(
    () =>
      ruleFeedbackEnabled
        ? getAdjacentWallIndexes(cells, puzzle.rows, puzzle.cols)
        : new Set<number>(),
    [cells, puzzle.cols, puzzle.rows, ruleFeedbackEnabled],
  )
  const canUndo = history.past.length > 0
  const canRedo = history.future.length > 0

  const clearIncidentEdges = (
    row: number,
    col: number,
    nextEdges: boolean[],
  ) => {
    incidentEdgeIndexes(row, col, puzzle.rows, puzzle.cols).forEach(
      (edgeIndex) => {
        nextEdges[edgeIndex] = false
      },
    )
  }

  const degreeForCell = (row: number, col: number, nextEdges: boolean[]) =>
    incidentEdgeIndexes(row, col, puzzle.rows, puzzle.cols).reduce(
      (count, edgeIndex) => count + (nextEdges[edgeIndex] ? 1 : 0),
      0,
    )

  const clearIfIsolatedPath = (
    point: Point,
    nextCells: Cell[],
    nextEdges: boolean[],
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
    nextEdges: boolean[],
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
    nextEdges: boolean[],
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
      }
      syncState(nextCells, nextEdges)
      dragCellRef.current = to
    }
  }

  const handleCellClick = (row: number, col: number) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }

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

    commitState(nextCells, nextEdges, {
      actionKey: `cycle:${row}:${col}`,
    })
  }

  const handleCellPointerDown = (
    row: number,
    col: number,
    button: number,
    pointerId: number,
  ) => {
    if (button !== 0 || activePointerIdRef.current !== null) return
    const cell = cellsRef.current[cellIndex(row, col, puzzle.cols)]
    if (cell.kind === 'clue' || cell.kind === 'wall') return
    activePointerIdRef.current = pointerId
    draggingRef.current = true
    dragModeRef.current = null
    dragCellRef.current = { row, col }
    dragStartSnapshotRef.current = null
    suppressClickRef.current = false
  }

  const handleCellPointerMove = (
    row: number,
    col: number,
    pointerId: number,
  ) => {
    if (!draggingRef.current || activePointerIdRef.current !== pointerId) {
      return
    }
    const next = { row, col }
    if (!areAdjacent(dragCellRef.current, next)) return
    suppressClickRef.current = true
    dragPathTo(next)
  }

  const generationStatusMessage =
    generationStatus === 'generating'
      ? 'Generating puzzle...'
      : generationStatus === 'slow'
        ? 'Still generating. You can cancel and retry with a new seed.'
        : generationStatus === 'error'
          ? (generationError ?? 'Puzzle generation failed.')
          : queuedGeneratedPuzzleCount > 0
            ? 'Next puzzle ready.'
            : ''
  const showGenerationStatus = generationStatusMessage.length > 0
  const generationStatusClassName = [
    'generation-status',
    !showGenerationStatus ? 'generation-status-hidden' : '',
    generationStatus === 'error' ? 'generation-status-error' : '',
  ]
    .filter(Boolean)
    .join(' ')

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
            aria-label={
              isGeneratingPuzzle ? 'Generating puzzle' : 'Generate puzzle'
            }
            title={
              generationError ??
              (queuedGeneratedPuzzleCount > 0
                ? 'Use prepared puzzle'
                : isGeneratingPuzzle
                  ? 'Generating puzzle...'
                  : 'Generate puzzle')
            }
            className="secondary"
            disabled={isGeneratingPuzzle && queuedGeneratedPuzzleCount === 0}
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
            onClick={() => resetPuzzle(puzzle)}
          >
            Reset
          </button>
          <button
            ref={settingsButtonRef}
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
        <div
          className={generationStatusClassName}
          role={
            showGenerationStatus
              ? generationStatus === 'error'
                ? 'alert'
                : 'status'
              : undefined
          }
          aria-hidden={!showGenerationStatus}
          aria-live="polite"
        >
          {showGenerationStatus && (
            <>
              <span>{generationStatusMessage}</span>
              {generationStatus === 'slow' && (
                <button
                  type="button"
                  className="status-action"
                  onClick={cancelGeneration}
                >
                  Cancel
                </button>
              )}
              {generationStatus === 'error' && (
                <button
                  type="button"
                  className="status-action"
                  onClick={generateNextPuzzle}
                >
                  Retry
                </button>
              )}
            </>
          )}
        </div>
        {isSettingsOpen && (
          <section
            ref={settingsPanelRef}
            className="settings-panel"
            aria-label="Settings"
          >
            <div className="theme-setting">
              <span>
                <strong>Theme</strong>
                <span>
                  {getThemeLabel(themePreference)}
                  {themePreference === 'system' && ` (${resolvedTheme})`}
                </span>
              </span>
              <button
                type="button"
                aria-label={`Theme: ${getThemeLabel(themePreference)}. Change theme.`}
                title={`Theme: ${getThemeLabel(themePreference)}`}
                className="secondary theme-cycle-button"
                onClick={() =>
                  setThemePreference((currentPreference) =>
                    getNextThemePreference(currentPreference),
                  )
                }
              >
                {themePreference === 'system' ? (
                  <FaAdjust className="theme-icon" />
                ) : themePreference === 'light' ? (
                  <FaSun className="theme-icon" />
                ) : (
                  <FaMoon className="theme-icon" />
                )}
              </button>
            </div>
            <label className="assist-toggle">
              <span>
                <strong>Rule feedback</strong>
                <span>Mark completed clues and flag rule violations.</span>
              </span>
              <input
                type="checkbox"
                checked={ruleFeedbackEnabled}
                onChange={(event) =>
                  setAssistSettings((currentSettings) => ({
                    ...currentSettings,
                    ruleFeedback: event.target.checked,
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
          clueStatuses={clueStatuses}
          incorrectWallIndexes={incorrectWallIndexes}
          isSolved={isSolved}
          onCellClick={handleCellClick}
          onCellPointerDown={handleCellPointerDown}
          onCellPointerMove={handleCellPointerMove}
        />
      </main>

      <footer className="app-footer">
        <SourceBadge
          aria-label="Open Yajilin source repository on GitHub"
          className="source-badge"
          href="https://github.com/taylorvance/yajilin"
          iconClassName="source-badge-icon"
          labelClassName="source-badge-label"
          unstyled
        />
        <BrandBadge
          className="brand-badge"
          iconClassName="brand-badge-icon"
          labelClassName="brand-badge-label"
          unstyled
        />
      </footer>
    </div>
  )
}

export default App
