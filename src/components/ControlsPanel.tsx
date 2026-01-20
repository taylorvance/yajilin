import { type Cell, type Direction } from '../logic/types'

type ControlsPanelProps = {
  selected: { row: number; col: number } | null
  selectedCell: Cell | null
  clueDir: Direction
  clueCount: number
  onClueDirChange: (dir: Direction) => void
  onClueCountChange: (value: number) => void
  onSetClue: () => void
  onClearCell: () => void
  loopCoverage: number
  wallDensity: number
  clueDensity: number
  onLoopCoverageChange: (value: number) => void
  onWallDensityChange: (value: number) => void
  onClueDensityChange: (value: number) => void
  onGenerate: () => void
  ioValue: string
  ioMessage: string | null
  onIoChange: (value: string) => void
  onExport: () => void
  onImport: () => void
  ruleIssues: string[]
  ruleMessage: string | null
}

const ControlsPanel = ({
  selected,
  selectedCell,
  clueDir,
  clueCount,
  onClueDirChange,
  onClueCountChange,
  onSetClue,
  onClearCell,
  loopCoverage,
  wallDensity,
  clueDensity,
  onLoopCoverageChange,
  onWallDensityChange,
  onClueDensityChange,
  onGenerate,
  ioValue,
  ioMessage,
  onIoChange,
  onExport,
  onImport,
  ruleIssues,
  ruleMessage,
}: ControlsPanelProps) => {
  return (
    <section className="panel">
      <h2>Cell editor</h2>
      <p className="panel-note">
        Tap cells to cycle empty → wall → path. Drag edges to draw or erase loop
        segments.
      </p>
      <div className="panel-block">
        <div className="selection-card">
          <div>
            <p className="label">Selected cell</p>
            <strong>
              {selected ? `r${selected.row + 1} c${selected.col + 1}` : 'none'}
            </strong>
          </div>
          <span className="pill">{selectedCell?.kind ?? 'empty'}</span>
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
                onClueDirChange(event.target.value as Direction)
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
              onChange={(event) => onClueCountChange(Number(event.target.value))}
            />
          </label>
          <div className="clue-actions">
            <button type="button" onClick={onSetClue} disabled={!selected}>
              Set clue
            </button>
            <button
              type="button"
              className="ghost"
              onClick={onClearCell}
              disabled={!selected}
            >
              Clear
            </button>
          </div>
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
              onChange={(event) => onLoopCoverageChange(Number(event.target.value))}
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
              onChange={(event) => onWallDensityChange(Number(event.target.value))}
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
              onChange={(event) => onClueDensityChange(Number(event.target.value))}
            />
          </label>
          <button type="button" onClick={onGenerate}>
            Generate puzzle
          </button>
          <p className="panel-note">
            This draft generator focuses on a single loop, random walls, and
            auto-counted clues.
          </p>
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
        <p className="label">JSON import/export</p>
        <div className="io-controls">
          <textarea
            value={ioValue}
            placeholder="Paste puzzle JSON or export the current grid."
            onChange={(event) => onIoChange(event.target.value)}
          />
          <div className="io-actions">
            <button type="button" onClick={onExport}>
              Export
            </button>
            <button type="button" className="ghost" onClick={onImport}>
              Import
            </button>
          </div>
          {ioMessage && <p className="io-message">{ioMessage}</p>}
        </div>
      </div>
    </section>
  )
}

export default ControlsPanel
