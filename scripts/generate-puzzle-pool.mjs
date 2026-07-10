import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'
import ts from 'typescript'

const defaults = {
  count: 12,
  samples: 36,
  rows: 7,
  cols: 7,
  seed: 'pool-v1',
  maxAttempts: 180,
  maxSolverNodes: 80_000,
  curationCandidates: 8,
  clueVariantsPerLayout: 3,
  output: 'public/puzzles/generated-puzzle-pool.json',
}

const readArgs = () => {
  const options = { ...defaults }
  const args = process.argv.slice(2)

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (!arg.startsWith('--')) {
      throw new Error(`Unexpected argument: ${arg}`)
    }

    const key = arg.slice(2)
    const rawValue = args[index + 1]
    if (!rawValue || rawValue.startsWith('--')) {
      throw new Error(`Missing value for ${arg}`)
    }
    index += 1

    if (!(key in options)) {
      throw new Error(`Unknown option: ${arg}`)
    }

    options[key] =
      typeof defaults[key] === 'number' ? Number(rawValue) : rawValue

    if (typeof defaults[key] === 'number' && !Number.isFinite(options[key])) {
      throw new Error(`Expected a number for ${arg}`)
    }
  }

  options.samples = Math.max(options.samples, options.count)
  return options
}

const entrySource = (entries) => `${JSON.stringify(entries, null, 2)}\n`

const buildLogicModules = async () => {
  const sourceDir = path.resolve('src/logic')
  const outputDir = path.join(tmpdir(), `yajilin-pool-${process.pid}`)

  await rm(outputDir, { recursive: true, force: true })
  await mkdir(outputDir, { recursive: true })
  await writeFile(path.join(outputDir, 'package.json'), '{"type":"commonjs"}\n')

  const files = await readdir(sourceDir)
  await Promise.all(
    files
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .map(async (file) => {
        const source = await readFile(path.join(sourceDir, file), 'utf8')
        const output = ts.transpileModule(source, {
          compilerOptions: {
            esModuleInterop: true,
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2022,
            verbatimModuleSyntax: false,
          },
          fileName: file,
        }).outputText

        await writeFile(
          path.join(outputDir, file.replace(/\.ts$/, '.js')),
          output,
          'utf8',
        )
      }),
  )

  return outputDir
}

const main = async () => {
  const options = readArgs()
  const outputDir = await buildLogicModules()
  const require = createRequire(import.meta.url)

  try {
    const { generatePlayPuzzle } = require(path.join(outputDir, 'generator.js'))
    const { encodePlayPuzzle } = require(path.join(outputDir, 'puzzleUrl.js'))

    const byEncoding = new Map()
    let failures = 0

    for (let sample = 1; sample <= options.samples; sample += 1) {
      const seed = `${options.seed}-${options.rows}x${options.cols}-${sample}`

      try {
        const puzzle = generatePlayPuzzle({
          rows: options.rows,
          cols: options.cols,
          seed,
          maxAttempts: options.maxAttempts,
          maxSolverNodes: options.maxSolverNodes,
          curationCandidates: options.curationCandidates,
          clueVariantsPerLayout: options.clueVariantsPerLayout,
        })
        const encoded = encodePlayPuzzle(puzzle)

        if (byEncoding.has(encoded)) continue

        byEncoding.set(encoded, {
          id: `pool-v1-${options.rows}x${options.cols}-${String(sample).padStart(3, '0')}`,
          title: `Generated ${options.rows}x${options.cols} #${String(byEncoding.size + 1).padStart(3, '0')}`,
          difficulty: puzzle.difficulty,
          encoded,
          metrics: {
            score: puzzle.generator.curation.score,
            nonTrivialClues: puzzle.generator.curation.nonTrivialClues,
            zeroClues: puzzle.generator.curation.zeroClues,
            overlappingCluePairs:
              puzzle.generator.curation.overlappingCluePairs,
            searchDecisionDepth:
              puzzle.generator.difficulty.searchDecisionDepth,
            searchNodes: puzzle.generator.difficulty.searchNodes,
          },
        })

        process.stdout.write(
          `accepted ${byEncoding.size}/${options.count} from ${seed}\n`,
        )
      } catch (error) {
        failures += 1
        process.stderr.write(
          `rejected ${seed}: ${
            error instanceof Error ? error.message : String(error)
          }\n`,
        )
      }
    }

    const entries = Array.from(byEncoding.values())
      .sort(
        (left, right) =>
          right.metrics.score - left.metrics.score ||
          right.metrics.searchDecisionDepth -
            left.metrics.searchDecisionDepth ||
          left.metrics.zeroClues - right.metrics.zeroClues,
      )
      .slice(0, options.count)
      .map((entry, index) => ({
        ...entry,
        id: `pool-v1-${options.rows}x${options.cols}-${String(index + 1).padStart(3, '0')}`,
        title: `Generated ${options.rows}x${options.cols} #${String(index + 1).padStart(3, '0')}`,
      }))

    if (entries.length < options.count) {
      throw new Error(
        `Only accepted ${entries.length} unique puzzles after ${options.samples} samples and ${failures} failures.`,
      )
    }

    const outputPath = path.resolve(options.output)
    await mkdir(path.dirname(outputPath), { recursive: true })
    await writeFile(outputPath, entrySource(entries), 'utf8')

    process.stdout.write(
      `wrote ${entries.length} puzzles to ${options.output}\n`,
    )
  } finally {
    await rm(outputDir, { recursive: true, force: true })
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : error}\n`)
  process.exitCode = 1
})
